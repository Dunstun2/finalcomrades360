#!/bin/bash
# deploy.sh - called by .cpanel.yml after file sync
# Must run from /home/vdranjxy/comrades-master for set_env_vars.py to work

LOG=/home/vdranjxy/logs/git-deploy.log
APP=/home/vdranjxy/comrades-master
LVE_UTILS=/usr/share/l.v.e-manager/utils

echo "--- deploy.sh started at $(date) ---" >> "$LOG"

# MUST cd into the app dir before calling set_env_vars.py
cd "$APP" || { echo "FATAL: cannot cd to $APP" >> "$LOG"; exit 1; }

# Step 1: Activate CloudLinux LVE environment
if [ -f "${LVE_UTILS}/activate" ]; then
  source "${LVE_UTILS}/activate" 2>>"$LOG" || true
  echo "LVE activate: OK" >> "$LOG"
else
  echo "ERROR: ${LVE_UTILS}/activate not found" >> "$LOG"
fi

# Step 2: Set CL_NODEHOME - must be called from app directory
if [ -f "${LVE_UTILS}/set_env_vars.py" ]; then
  ENVVARS=$( cd "$APP" && "${LVE_UTILS}/set_env_vars.py" nodejs 2>/dev/null )
  if [ -n "$ENVVARS" ]; then
    eval "$ENVVARS" || true
    echo "CL_NODEHOME=${CL_NODEHOME}" >> "$LOG"
  else
    echo "WARNING: set_env_vars.py returned nothing" >> "$LOG"
  fi
else
  echo "ERROR: set_env_vars.py not found" >> "$LOG"
fi

# Step 3: Put real node binary on PATH
if [ -n "$CL_NODEHOME" ] && [ -f "${CL_NODEHOME}/usr/bin/node" ]; then
  export PATH="${CL_NODEHOME}/usr/bin:$PATH"
  echo "Using node from: ${CL_NODEHOME}/usr/bin" >> "$LOG"
else
  echo "CL_NODEHOME node not found, scanning /opt/alt ..." >> "$LOG"
  # Find the real node binary by scanning all alt-nodejs installations
  for CANDIDATE in $(find /opt/alt -name "node" -type f 2>/dev/null | grep -v wrapper | sort -rV); do
    if [ -x "$CANDIDATE" ]; then
      export PATH="$(dirname $CANDIDATE):$PATH"
      echo "Found node at: $CANDIDATE" >> "$LOG"
      break
    fi
  done
fi

# Confirm node/npm are available
echo "node: $(which node 2>/dev/null || echo NOT FOUND) $(node --version 2>/dev/null || echo '')" >> "$LOG"
echo "npm:  $(which npm  2>/dev/null || echo NOT FOUND) $(npm  --version 2>/dev/null || echo '')" >> "$LOG"

# Abort if node still not found
if ! command -v node &>/dev/null; then
  echo "FATAL: node not found after all PATH attempts. Deploy aborted." >> "$LOG"
  echo "Hint: run 'find /opt/alt -name node -type f' on the server to locate it." >> "$LOG"
  exit 1
fi

# 2b. Install/update backend dependencies
echo "--- npm install ---" >> "$LOG"
cd "$APP" && npm install --production --no-audit --no-fund >> "$LOG" 2>&1
echo "npm install exit code: $?" >> "$LOG"

# 2c. Run database migrations
echo "--- migrations ---" >> "$LOG"
cd "$APP" && NODE_ENV=production node scripts/run_migrations.js >> "$LOG" 2>&1
echo "migrations exit code: $?" >> "$LOG"

# 3. Restart PM2 processes
echo "--- pm2 restart ---" >> "$LOG"
PM2="$APP/node_modules/.bin/pm2"
cd "$APP" && $PM2 restart comrades360 --update-env >> "$LOG" 2>&1 || true
cd "$APP" && $PM2 restart comrades-whatsapp --update-env >> "$LOG" 2>&1 || true
cd "$APP" && $PM2 save >> "$LOG" 2>&1 || true

echo "--- deploy.sh completed at $(date) ---" >> "$LOG"
echo "" >> "$LOG"
