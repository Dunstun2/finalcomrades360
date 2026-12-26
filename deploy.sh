#!/bin/bash
# deploy.sh - called by .cpanel.yml after file sync
# Replicates what node_wrapper does to get a working node/npm/pm2

LOG=/home/vdranjxy/logs/git-deploy.log
LVE_UTILS=/usr/share/l.v.e-manager/utils

echo "--- deploy.sh started at $(date) ---" >> "$LOG"

# Step 1: Activate CloudLinux LVE node environment (same as node_wrapper does)
if [ -f "${LVE_UTILS}/activate" ]; then
  source "${LVE_UTILS}/activate" >> "$LOG" 2>&1 || true
  echo "LVE activate: OK" >> "$LOG"
else
  echo "ERROR: ${LVE_UTILS}/activate not found" >> "$LOG"
fi

# Step 2: Set CL_NODEHOME env var (same as node_wrapper does)
if [ -f "${LVE_UTILS}/set_env_vars.py" ]; then
  eval "$( ${LVE_UTILS}/set_env_vars.py nodejs 2>/dev/null )" || true
  echo "CL_NODEHOME=${CL_NODEHOME}" >> "$LOG"
else
  echo "ERROR: set_env_vars.py not found" >> "$LOG"
fi

# Step 3: Put real node binary on PATH
if [ -n "$CL_NODEHOME" ] && [ -f "${CL_NODEHOME}/usr/bin/node" ]; then
  export PATH="${CL_NODEHOME}/usr/bin:$PATH"
  echo "PATH set to use ${CL_NODEHOME}/usr/bin" >> "$LOG"
else
  # Fallback: try known CloudLinux alt-nodejs paths
  for CANDIDATE in \
    /opt/alt/alt-nodejs20/usr/bin \
    /opt/alt/alt-nodejs18/usr/bin \
    /opt/alt/alt-nodejs16/usr/bin; do
    if [ -f "${CANDIDATE}/node" ]; then
      export PATH="${CANDIDATE}:$PATH"
      echo "Fallback PATH set to ${CANDIDATE}" >> "$LOG"
      break
    fi
  done
fi

# Confirm node/npm are available
echo "node: $(which node 2>/dev/null || echo NOT FOUND) $(node --version 2>/dev/null || echo '')" >> "$LOG"
echo "npm:  $(which npm  2>/dev/null || echo NOT FOUND) $(npm  --version 2>/dev/null || echo '')" >> "$LOG"

# Abort if node still not found
if ! command -v node &>/dev/null; then
  echo "FATAL: node not found after PATH setup. Deploy cannot continue." >> "$LOG"
  exit 1
fi

# 2b. Install/update backend dependencies
echo "--- npm install ---" >> "$LOG"
cd /home/vdranjxy/comrades-master && npm install --production --no-audit --no-fund >> "$LOG" 2>&1
echo "npm install exit code: $?" >> "$LOG"

# 2c. Run database migrations
echo "--- migrations ---" >> "$LOG"
cd /home/vdranjxy/comrades-master && NODE_ENV=production node scripts/run_migrations.js >> "$LOG" 2>&1
echo "migrations exit code: $?" >> "$LOG"

# 3. Restart PM2 processes
echo "--- pm2 restart ---" >> "$LOG"
PM2=/home/vdranjxy/comrades-master/node_modules/.bin/pm2
cd /home/vdranjxy/comrades-master && $PM2 restart comrades360 --update-env >> "$LOG" 2>&1 || true
cd /home/vdranjxy/comrades-master && $PM2 restart comrades-whatsapp --update-env >> "$LOG" 2>&1 || true
cd /home/vdranjxy/comrades-master && $PM2 save >> "$LOG" 2>&1 || true

echo "--- deploy.sh completed at $(date) ---" >> "$LOG"
echo "" >> "$LOG"
