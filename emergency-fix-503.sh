#!/bin/bash
# EMERGENCY FIX for 503 errors - directly fixes ultraFast.controller.js
# Use this if git pull is stuck/failing
# Run via SSH: bash emergency-fix-503.sh

set -e

FILE="/home/vdranjxy/comrades-master/modules/platform/controllers/ultraFast.controller.js"

echo "=== EMERGENCY 503 FIX ===="
echo ""

# 1. Check current state
echo "[1] Checking current file..."
LINE_COUNT=$(wc -l < "$FILE")
EXPORTS_COUNT=$(grep -c "module\.exports" "$FILE" || echo 0)
echo "   Current lines: $LINE_COUNT"
echo "   module.exports found: $EXPORTS_COUNT"

if [ "$EXPORTS_COUNT" -eq 1 ]; then
    echo "   ✅ File appears to be fixed already!"
    echo "   Restarting PM2 anyway..."
    cd /home/vdranjxy/comrades-master
    pm2 restart comrades360
    exit 0
fi

# 2. Backup
echo ""
echo "[2] Creating backup..."
cp "$FILE" "${FILE}.backup.$(date +%s)"
echo "   ✅ Backup created"

# 3. Fix the file - keep only first 798 lines (removes duplicate content)
echo ""
echo "[3] Fixing file (removing duplicate content)..."
head -n 798 "$FILE" > "${FILE}.tmp"

# Add closing brace if missing
if ! tail -n 1 "${FILE}.tmp" | grep -q "^};$"; then
    echo "};" >> "${FILE}.tmp"
fi

mv "${FILE}.tmp" "$FILE"

# 4. Verify fix
echo ""
echo "[4] Verifying fix..."
NEW_LINE_COUNT=$(wc -l < "$FILE")
NEW_EXPORTS_COUNT=$(grep -c "module\.exports" "$FILE" || echo 0)
echo "   New lines: $NEW_LINE_COUNT"
echo "   module.exports count: $NEW_EXPORTS_COUNT"

if [ "$NEW_EXPORTS_COUNT" -eq 1 ]; then
    echo "   ✅ Fix successful!"
else
    echo "   ⚠️  Fix may have failed. Restoring backup..."
    cp "${FILE}.backup."* "$FILE"
    echo "   Backup restored. Please check manually."
    exit 1
fi

# 5. Restart PM2
echo ""
echo "[5] Restarting PM2..."
cd /home/vdranjxy/comrades-master
pm2 stop comrades360
sleep 2
pm2 start comrades360
sleep 3

# 6. Check result
echo ""
echo "[6] Checking logs..."
pm2 logs comrades360 --nostream --lines 20 | grep -E "(Loading|✅|❌|FAILED|operational)"

echo ""
echo "=== FIX COMPLETE ==="
echo ""
echo "Test the API:"
echo "  curl -s http://localhost:5000/api/platform/config/delivery_route_fees | head -c 100"
echo ""
echo "If still failing, check full logs:"
echo "  pm2 logs comrades360 --lines 50"
