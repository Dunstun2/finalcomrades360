#!/bin/bash
# Diagnostic script to find why cPanel Git deployment is stuck
# Run via SSH: bash diagnose-cpanel-deploy.sh

echo "=== CPANEL GIT DEPLOYMENT DIAGNOSTICS ==="
echo ""

# 1. Check if deploy script is running
echo "[1] Checking for running deployment processes..."
ps aux | grep -E "deploy.sh|git|npm install" | grep -v grep
if [ $? -eq 0 ]; then
    echo "   ⚠️  Found running process(es) - deployment may be in progress"
    echo "   PIDs above may need to be killed if stuck"
else
    echo "   ✅ No deployment processes running"
fi

echo ""
echo "[2] Checking deploy.sh status..."
if [ -f /home/vdranjxy/deploy.sh ]; then
    echo "   ✅ deploy.sh exists"
    ls -lh /home/vdranjxy/deploy.sh
else
    echo "   ❌ deploy.sh not found"
fi

echo ""
echo "[3] Checking deployment log..."
if [ -f /home/vdranjxy/logs/git-deploy.log ]; then
    echo "   Last 30 lines of deployment log:"
    tail -n 30 /home/vdranjxy/logs/git-deploy.log
else
    echo "   ⚠️  No deployment log found"
fi

echo ""
echo "[4] Checking git repository status..."
cd /home/vdranjxy/comrades-master
echo "   Current branch: $(git branch --show-current)"
echo "   Current commit: $(git log -1 --oneline)"
echo "   Remote commit:  $(git log origin/main -1 --oneline)"
echo ""
echo "   Git status:"
git status -s

echo ""
echo "[5] Checking file locks..."
find /home/vdranjxy/comrades-master -name "*.lock" -o -name ".git/index.lock" 2>/dev/null
if [ $? -ne 0 ]; then
    echo "   ✅ No lock files found"
fi

echo ""
echo "[6] Checking PM2 status..."
pm2 list

echo ""
echo "[7] Checking disk space..."
df -h /home/vdranjxy

echo ""
echo "[8] Checking npm install status..."
if [ -d /home/vdranjxy/comrades-master/node_modules ]; then
    echo "   ✅ node_modules exists"
    echo "   Size: $(du -sh /home/vdranjxy/comrades-master/node_modules)"
else
    echo "   ⚠️  node_modules missing"
fi

echo ""
echo "=== DIAGNOSTICS COMPLETE ==="
echo ""
echo "Common issues and fixes:"
echo "  1. Stuck process: Kill with 'kill -9 <PID>' from section [1]"
echo "  2. Git lock: Remove with 'rm .git/index.lock'"
echo "  3. Out of space: Clean node_modules or old backups"
echo "  4. Use emergency script: bash emergency-fix-503.sh"
