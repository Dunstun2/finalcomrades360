#!/bin/bash
# deploy.sh - called by .cpanel.yml after file sync
# Uses hardcoded /opt/alt node paths - no dependency on set_env_vars.py

LOG=/home/vdranjxy/logs/git-deploy.log
APP=/home/vdranjxy/comrades-master

echo "--- deploy.sh started at $(date) ---" >> "$LOG"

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

export PATH="${NODE_BIN}:$PATH"
echo "node: ${NODE_BIN}/node $(${NODE_BIN}/node --version 2>/dev/null)" >> "$LOG"
echo "npm:  ${NODE_BIN}/npm $(${NODE_BIN}/npm --version 2>/dev/null)" >> "$LOG"

# 2b. Install/update backend dependencies
# --ignore-scripts prevents @whiskeysockets/baileys postinstall hitting EAGAIN fork limit
# --omit=dev is the modern equivalent of --production
echo "--- npm install ---" >> "$LOG"
cd "$APP" && npm install --omit=dev --ignore-scripts --no-audit --no-fund >> "$LOG" 2>&1
echo "npm install exit: $?" >> "$LOG"

# 2c. Run database migrations
echo "--- migrations ---" >> "$LOG"
cd "$APP" && NODE_ENV=production node scripts/run_migrations.js >> "$LOG" 2>&1
echo "migrations exit: $?" >> "$LOG"

# 3. Restart PM2 - use global pm2 if available, else local
echo "--- pm2 restart ---" >> "$LOG"
if command -v pm2 &>/dev/null; then
  PM2="pm2"
  echo "Using global pm2: $(which pm2)" >> "$LOG"
elif [ -x "${NODE_BIN}/pm2" ]; then
  PM2="${NODE_BIN}/pm2"
  echo "Using node bin pm2: ${NODE_BIN}/pm2" >> "$LOG"
elif [ -x "$APP/node_modules/.bin/pm2" ]; then
  PM2="$APP/node_modules/.bin/pm2"
  echo "Using local pm2: $APP/node_modules/.bin/pm2" >> "$LOG"
else
  echo "ERROR: pm2 not found. Installing globally..." >> "$LOG"
  npm install -g pm2 >> "$LOG" 2>&1
  PM2="pm2"
fi

cd "$APP" && $PM2 restart comrades360 --update-env >> "$LOG" 2>&1 || true
cd "$APP" && $PM2 restart comrades-whatsapp --update-env >> "$LOG" 2>&1 || true
cd "$APP" && $PM2 save >> "$LOG" 2>&1 || true

echo "--- deploy.sh completed at $(date) ---" >> "$LOG"
echo "" >> "$LOG"
