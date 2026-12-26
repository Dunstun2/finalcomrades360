#!/bin/bash
# Script to unstuck cPanel Git deployment and force it to complete
# Run via SSH: bash unstuck-deploy.sh

set -e

echo "=== UNSTUCK CPANEL GIT DEPLOYMENT ==="
echo ""

# 1. Kill any stuck deployment processes
echo "[1] Killing stuck deployment processes..."
pkill -9 -f "deploy.sh" 2>/dev/null && echo "   ✅ Killed deploy.sh" || echo "   No deploy.sh process found"
pkill -9 -f "git pull" 2>/dev/null && echo "   ✅ Killed git pull" || echo "   No git pull process found"
pkill -9 -f "npm install" 2>/dev/null && echo "   ✅ Killed npm install" || echo "   No npm install process found"

sleep 2

# 2. Remove any git locks
echo ""
echo "[2] Removing git locks..."
cd /home/vdranjxy/comrades-master
rm -f .git/index.lock 2>/dev/null && echo "   ✅ Removed .git/index.lock" || echo "   No lock file found"
rm -f .git/HEAD.lock 2>/dev/null && echo "   ✅ Removed .git/HEAD.lock" || echo "   No HEAD lock found"

# 3. Reset git state
echo ""
echo "[3] Resetting git state..."
git reset --hard >> /dev/null 2>&1 && echo "   ✅ Git reset successful" || echo "   ⚠️  Git reset had issues"

# 4. Fetch latest from origin
echo ""
echo "[4] Fetching latest code..."
git fetch origin main
CURRENT=$(git rev-parse HEAD)
REMOTE=$(git rev-parse origin/main)
echo "   Current: $CURRENT"
echo "   Remote:  $REMOTE"

if [ "$CURRENT" != "$REMOTE" ]; then
    echo "   ⚠️  Local is behind remote - pulling..."
    git reset --hard origin/main
    echo "   ✅ Updated to latest commit"
else
    echo "   ✅ Already at latest commit"
fi

# 5. Verify the ultraFast fix
echo ""
echo "[5] Verifying ultraFast.controller.js fix..."
FILE="/home/vdranjxy/comrades-master/modules/platform/controllers/ultraFast.controller.js"
EXPORTS_COUNT=$(grep -c "module\.exports" "$FILE" || echo 0)
LINE_COUNT=$(wc -l < "$FILE")
echo "   Lines: $LINE_COUNT"
echo "   module.exports count: $EXPORTS_COUNT"

if [ "$EXPORTS_COUNT" -eq 1 ] && [ "$LINE_COUNT" -lt 1000 ]; then
    echo "   ✅ File looks correct"
elif [ "$EXPORTS_COUNT" -gt 1 ]; then
    echo "   ❌ File still has duplicates - applying emergency fix..."
    head -n 798 "$FILE" > "${FILE}.tmp"
    echo "};" >> "${FILE}.tmp"
    mv "${FILE}.tmp" "$FILE"
    echo "   ✅ Emergency fix applied"
fi

# 6. Run npm install if needed
echo ""
echo "[6] Checking dependencies..."
if [ ! -d "node_modules" ] || [ "package.json" -nt "node_modules" ]; then
    echo "   Running npm install..."
    npm install --omit=dev --ignore-scripts --no-audit --no-fund
    echo "   ✅ Dependencies installed"
else
    echo "   ✅ Dependencies up to date"
fi

# 7. Restart PM2
echo ""
echo "[7] Restarting PM2..."
pm2 stop comrades360 comrades-whatsapp || true
sleep 2
pm2 start comrades360 || pm2 restart comrades360
pm2 start comrades-whatsapp || pm2 restart comrades-whatsapp
pm2 save
sleep 3

# 8. Verify server is working
echo ""
echo "[8] Testing server..."
RESPONSE=$(curl -s -w "%{http_code}" -o /dev/null http://localhost:5000/api/platform/status 2>/dev/null || echo "000")
if [ "$RESPONSE" = "200" ] || [ "$RESPONSE" = "404" ]; then
    echo "   ✅ Server responding (HTTP $RESPONSE)"
else
    echo "   ⚠️  Server returned HTTP $RESPONSE (may still be starting)"
fi

# 9. Show recent logs
echo ""
echo "[9] Recent PM2 logs:"
pm2 logs comrades360 --nostream --lines 15 | grep -E "(Loading|✅|❌|FAILED|operational|routes)" | tail -10

echo ""
echo "=== DEPLOYMENT UNSTUCK COMPLETE ==="
echo ""
echo "Next steps:"
echo "  1. Check if 503 errors are gone"
echo "  2. Test: curl http://localhost:5000/api/platform/config/delivery_route_fees"
echo "  3. View logs: pm2 logs comrades360 --lines 30"
echo "  4. If still stuck, check: tail -f /home/vdranjxy/logs/git-deploy.log"
