#!/bin/bash
# deploy.sh - called by .cpanel.yml after file sync
# Uses hardcoded /opt/alt node paths - no dependency on set_env_vars.py

LOG=/home/vdranjxy/logs/git-deploy.log
APP=/home/vdranjxy/comrades-master

# Ensure HOME and PM2_HOME are always set inside cPanel's restricted deploy shell
export HOME="${HOME:-/home/vdranjxy}"
export PM2_HOME="${PM2_HOME:-/home/vdranjxy/.pm2}"
# Limit Node's default libuv/V8 thread pools so CloudLinux NPROC isn't exhausted
export UV_THREADPOOL_SIZE="${UV_THREADPOOL_SIZE:-2}"

echo "--- deploy.sh started at $(date) (commit $(git -C /home/vdranjxy/production/finalcomrades360 rev-parse --short HEAD 2>/dev/null || echo unknown)) ---" >> "$LOG"

# Hardcoded node binary search order: prefer 20, fall back to 22, 18
NODE_BIN=""
for CANDIDATE in \
  /opt/alt/alt-nodejs20/root/usr/bin \
  /opt/alt/alt-nodejs22/root/usr/bin \
  /opt/alt/alt-nodejs18/root/usr/bin; do
  if [ -x "${CANDIDATE}/node" ]; then
    NODE_BIN="$CANDIDATE"
    break
  fi
done

if [ -z "$NODE_BIN" ]; then
  echo "FATAL: no node binary found in /opt/alt. Deploy aborted." >> "$LOG"
  exit 1
fi

export PATH="/home/vdranjxy/nodevenv/comrades-master/20/bin:${NODE_BIN}:$PATH"
echo "node: ${NODE_BIN}/node $(${NODE_BIN}/node --version 2>/dev/null)" >> "$LOG"

# 2b. Install/update backend dependencies ONLY when package.json / lockfile changed
# Skipping npm install when dependencies haven't changed prevents CloudLinux NPROC timeouts.
echo "--- npm install check ---" >> "$LOG"
cd "$APP" || { echo "FATAL: cannot cd to $APP" >> "$LOG"; exit 1; }
PKG_HASH_FILE="$APP/.pkg-installed.sha256"
CURRENT_PKG_HASH=""
if [ -f "$APP/package-lock.json" ]; then
  CURRENT_PKG_HASH=$(sha256sum "$APP/package.json" "$APP/package-lock.json" 2>/dev/null | sha256sum | awk '{print $1}')
else
  CURRENT_PKG_HASH=$(sha256sum "$APP/package.json" 2>/dev/null | awk '{print $1}')
fi

PREV_PKG_HASH=""
if [ -f "$PKG_HASH_FILE" ]; then
  PREV_PKG_HASH=$(cat "$PKG_HASH_FILE" 2>/dev/null)
fi

if [ -d "$APP/node_modules" ] && [ -n "$CURRENT_PKG_HASH" ] && [ "$CURRENT_PKG_HASH" = "$PREV_PKG_HASH" ]; then
  echo "package.json unchanged - skipping npm install" >> "$LOG"
else
  echo "Running npm install (dependencies changed or node_modules missing)..." >> "$LOG"
  if command -v timeout &>/dev/null; then
    timeout 90 npm install --omit=dev --ignore-scripts --no-audit --no-fund --prefer-offline >> "$LOG" 2>&1
    NPM_EXIT=$?
  else
    npm install --omit=dev --ignore-scripts --no-audit --no-fund --prefer-offline >> "$LOG" 2>&1
    NPM_EXIT=$?
  fi
  echo "npm install exit: $NPM_EXIT" >> "$LOG"
  if [ "$NPM_EXIT" -eq 0 ] && [ -n "$CURRENT_PKG_HASH" ]; then
    echo "$CURRENT_PKG_HASH" > "$PKG_HASH_FILE"
  fi
fi

# 2c. Run database migrations
echo "--- migrations ---" >> "$LOG"
cd "$APP" && NODE_ENV=production "${NODE_BIN}/node" scripts/run_migrations.js >> "$LOG" 2>&1
echo "migrations exit: $?" >> "$LOG"

# 3. Restart PM2 - check nodevenv, global, node bin, then local (never run npm install -g here)
echo "--- pm2 restart ---" >> "$LOG"
PM2=""
for PM2_CANDIDATE in \
  /home/vdranjxy/nodevenv/comrades-master/20/bin/pm2 \
  "$(command -v pm2 2>/dev/null)" \
  "${NODE_BIN}/pm2" \
  "$APP/node_modules/.bin/pm2"; do
  if [ -n "$PM2_CANDIDATE" ] && [ -x "$PM2_CANDIDATE" ]; then
    PM2="$PM2_CANDIDATE"
    break
  fi
done

if [ -n "$PM2" ]; then
  echo "Using pm2: $PM2" >> "$LOG"
  cd "$APP" && "$PM2" restart comrades360 --update-env >> "$LOG" 2>&1 || true
  cd "$APP" && "$PM2" restart comrades-whatsapp --update-env >> "$LOG" 2>&1 || true
  cd "$APP" && "$PM2" save >> "$LOG" 2>&1 || true
else
  echo "WARNING: pm2 binary not found; skipping PM2 restart." >> "$LOG"
fi

echo "--- deploy.sh completed at $(date) ---" >> "$LOG"
echo "" >> "$LOG"
