#!/bin/bash
# Manual deployment script to fix 503 errors - bypasses cPanel Git UI
# Run this via SSH: bash force-deploy-fix.sh

set -e

LOG=/home/vdranjxy/logs/manual-deploy-$(date +%Y%m%d-%H%M%S).log
echo "=== Manual Deployment Started at $(date) ===" | tee -a "$LOG"

# 1. Stop PM2 to prevent conflicts
echo "[1/6] Stopping PM2 processes..." | tee -a "$LOG"
cd /home/vdranjxy/comrades-master
pm2 stop comrades360 comrades-whatsapp >> "$LOG" 2>&1 || true

# 2. Backup current files
echo "[2/6] Creating backup..." | tee -a "$LOG"
BACKUP_DIR="/home/vdranjxy/backups/pre-fix-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
cp -r /home/vdranjxy/comrades-master/modules/platform/controllers/ultraFast.controller.js "$BACKUP_DIR/" 2>/dev/null || true
echo "   Backup saved to: $BACKUP_DIR" | tee -a "$LOG"

# 3. Pull latest code from GitHub
echo "[3/6] Pulling latest code from GitHub..." | tee -a "$LOG"
cd /home/vdranjxy/comrades-master
git fetch origin main >> "$LOG" 2>&1
git reset --hard origin/main >> "$LOG" 2>&1
echo "   Current commit: $(git log -1 --oneline)" | tee -a "$LOG"

# 4. Verify the fix
echo "[4/6] Verifying ultraFast.controller.js..." | tee -a "$LOG"
FILE="/home/vdranjxy/comrades-master/modules/platform/controllers/ultraFast.controller.js"
LINE_COUNT=$(wc -l < "$FILE")
EXPORTS_COUNT=$(grep -c "module\.exports" "$FILE" || echo 0)
echo "   File lines: $LINE_COUNT" | tee -a "$LOG"
echo "   module.exports count: $EXPORTS_COUNT" | tee -a "$LOG"

if [ "$EXPORTS_COUNT" -eq 1 ]; then
    echo "   ✅ File looks correct (single module.exports)" | tee -a "$LOG"
elif [ "$EXPORTS_COUNT" -gt 1 ]; then
    echo "   ⚠️  WARNING: Multiple module.exports found!" | tee -a "$LOG"
    echo "   Git pull may have failed. Check manually." | tee -a "$LOG"
else
    echo "   ⚠️  WARNING: No module.exports found!" | tee -a "$LOG"
fi

# 5. Restart PM2
echo "[5/6] Starting PM2 processes..." | tee -a "$LOG"
pm2 start comrades360 >> "$LOG" 2>&1 || pm2 restart comrades360 >> "$LOG" 2>&1
pm2 start comrades-whatsapp >> "$LOG" 2>&1 || pm2 restart comrades-whatsapp >> "$LOG" 2>&1
sleep 3

# 6. Check status
echo "[6/6] Checking status..." | tee -a "$LOG"
pm2 list | tee -a "$LOG"

echo "" | tee -a "$LOG"
echo "=== Deployment Complete at $(date) ===" | tee -a "$LOG"
echo "" | tee -a "$LOG"
echo "📋 Next steps:" | tee -a "$LOG"
echo "   1. Check logs: pm2 logs comrades360 --lines 30" | tee -a "$LOG"
echo "   2. Test API: curl -s http://localhost:5000/api/platform/config/delivery_route_fees | head -c 200" | tee -a "$LOG"
echo "   3. If still failing, check: cat $LOG" | tee -a "$LOG"
echo "" | tee -a "$LOG"

# Show recent logs
echo "Recent PM2 logs:" | tee -a "$LOG"
pm2 logs comrades360 --nostream --lines 15 2>&1 | tee -a "$LOG"
