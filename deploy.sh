#!/bin/bash
# deploy.sh - runs as vdranjxy user via cPanel deploy hook
# Loads the full user environment so node/npm/pm2 are available

LOG=/home/vdranjxy/logs/git-deploy.log

echo "--- deploy.sh started at $(date) ---" >> "$LOG"

# Load user environment (this is what gives access to nodevenv node)
source /home/vdranjxy/.bash_profile >> "$LOG" 2>&1 || true
source /home/vdranjxy/.bashrc >> "$LOG" 2>&1 || true

# Activate the Node.js virtual environment for comrades-master (Node 20)
NODEVENV=/home/vdranjxy/nodevenv/comrades-master/20
if [ -f "$NODEVENV/bin/activate" ]; then
  source "$NODEVENV/bin/activate" >> "$LOG" 2>&1
  echo "Activated nodevenv: $NODEVENV" >> "$LOG"
else
  echo "WARNING: nodevenv not found at $NODEVENV" >> "$LOG"
fi

# Confirm node/npm are available
echo "node: $(which node 2>/dev/null || echo NOT FOUND) $(node --version 2>/dev/null)" >> "$LOG"
echo "npm:  $(which npm 2>/dev/null || echo NOT FOUND) $(npm --version 2>/dev/null)" >> "$LOG"
echo "pm2:  $(which pm2 2>/dev/null || echo NOT FOUND)" >> "$LOG"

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
cd /home/vdranjxy/comrades-master && pm2 restart comrades360 --update-env >> "$LOG" 2>&1 || true
cd /home/vdranjxy/comrades-master && pm2 restart comrades-whatsapp --update-env >> "$LOG" 2>&1 || true
cd /home/vdranjxy/comrades-master && pm2 save >> "$LOG" 2>&1 || true

echo "--- deploy.sh completed at $(date) ---" >> "$LOG"
echo "" >> "$LOG"
