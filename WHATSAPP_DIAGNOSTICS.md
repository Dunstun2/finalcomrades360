# WhatsApp Connection Diagnostics Guide

## 🔍 Quick Diagnosis Commands

### 1. Check if WhatsApp Worker is Running
```bash
# Check PM2 process status
pm2 list

# Expected output should show:
# comrades-whatsapp | online | 0 | 50MB

# If NOT running, start it:
pm2 start whatsapp-worker.js --name comrades-whatsapp
```

### 2. Check Worker Health
```bash
# Test if worker responds
curl http://127.0.0.1:5005/health

# Expected: {"status":"ok","worker":"comrades-whatsapp","isReady":true/false}
```

### 3. Get Current WhatsApp Status
```bash
# Full status including QR code
curl http://127.0.0.1:5005/status

# Response shows:
# - isReady: true/false
# - status: initializing | qr_ready | pairing | ready | disconnected | error
# - qr: "QR_CODE_STRING" (if available)
# - uptime: seconds
# - memoryMb: RAM usage
```

### 4. View Worker Logs in Real-Time
```bash
# Live logs with timestamps
pm2 logs comrades-whatsapp --lines 100

# Filter for errors only
pm2 logs comrades-whatsapp --err

# Save logs to file
pm2 logs comrades-whatsapp --lines 500 > whatsapp-debug.log
```

---

## 🚨 Common Issues & Solutions

### Issue #1: Worker Process Not Running
**Symptoms:**
- Cannot access http://127.0.0.1:5005/status
- Error: "WhatsApp worker is offline"
- PM2 list shows process as "stopped" or "errored"

**Diagnosis:**
```bash
pm2 list | grep whatsapp
pm2 describe comrades-whatsapp
```

**Solutions:**
```bash
# Option A: Start the worker
pm2 start whatsapp-worker.js --name comrades-whatsapp

# Option B: Restart if already exists
pm2 restart comrades-whatsapp

# Option C: Delete and recreate
pm2 delete comrades-whatsapp
pm2 start whatsapp-worker.js --name comrades-whatsapp --max-memory-restart 500M

# Save PM2 configuration
pm2 save
```

---

### Issue #2: Worker Running but QR Not Generated
**Symptoms:**
- Worker is online but status is "initializing" for >60 seconds
- No QR code appears
- Status stuck at "connecting"

**Diagnosis:**
```bash
# Check worker logs
pm2 logs comrades-whatsapp --lines 50

# Look for these patterns:
# ❌ "Fatal Error in initWhatsApp"
# ❌ "Connection closed"
# ❌ "Baileys loading failed"
```

**Solutions:**
```bash
# 1. Restart worker with fresh session
curl -X POST http://127.0.0.1:5005/restart

# 2. If still failing, hard reset (clears session)
curl -X POST http://127.0.0.1:5005/logout

# 3. Check session directory permissions
ls -la backend/.wwebjs_auth/baileys_session/
# Should be owned by your app user, not root

# 4. Fix permissions if needed
sudo chown -R $USER:$USER backend/.wwebjs_auth/
chmod -R 755 backend/.wwebjs_auth/

# 5. Restart worker
pm2 restart comrades-whatsapp
```

---

### Issue #3: QR Generated But Won't Scan
**Symptoms:**
- QR code appears in admin panel
- WhatsApp app says "QR code invalid" or "Already used"
- Status shows "qr_ready" but never changes to "ready"

**Diagnosis:**
```bash
# Get QR code directly
curl http://127.0.0.1:5005/qr

# Check if QR is refreshing
# QR codes expire after 45 seconds, worker should auto-generate new ones
pm2 logs comrades-whatsapp --lines 20 | grep "QR Code Generated"
```

**Solutions:**
```bash
# 1. Hard reset and generate fresh QR
curl -X POST http://127.0.0.1:5005/logout

# Wait 3-5 seconds for restart
sleep 5

# 2. Get new QR
curl http://127.0.0.1:5005/qr

# 3. Alternative: Use Pairing Code instead of QR
# Replace 0757588395 with your WhatsApp number
node backend/scripts/pair-whatsapp.js 0757588395

# Or via API:
curl -X POST http://127.0.0.1:5005/pairing-code \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"0757588395"}'

# 4. If still failing, check WhatsApp app version
# Make sure you're using official WhatsApp (not Business or GB WhatsApp)
# Update to latest version from Play Store/App Store
```

---

### Issue #4: Connection Drops After Scanning
**Symptoms:**
- QR scans successfully
- Connection established briefly
- Status changes to "disconnected" or "error"
- Logs show "Connection closed. Code: 401" or "loggedOut"

**Diagnosis:**
```bash
pm2 logs comrades-whatsapp --lines 100 | grep -A5 "Connection closed"

# Look for status codes:
# 401 = Logged out / Auth failed
# 408 = Timeout
# 428 = Connection lost
# 440 = Session replaced
```

**Solutions:**
```bash
# 1. Clear corrupted session
curl -X POST http://127.0.0.1:5005/logout

# 2. Check firewall/port access
# WhatsApp Web needs outbound access to:
# - web.whatsapp.com (443)
# - g.whatsapp.net (443, 5222)
sudo ufw status
# Ensure outbound HTTPS is allowed

# 3. Check server time (CRITICAL!)
# WhatsApp rejects connections with wrong timestamps
date
timedatectl status

# If time is wrong, sync it:
sudo timedatectl set-ntp true
sudo systemctl restart systemd-timesyncd

# 4. Restart worker after time fix
pm2 restart comrades-whatsapp

# 5. Check for multiple sessions
# Only ONE device/session can be linked at a time
# Unlink all other "Comrades360" sessions in WhatsApp app
```

---

### Issue #5: Memory/Performance Issues
**Symptoms:**
- Worker restarts frequently
- High memory usage (>500MB)
- Status: "error" after running for hours
- PM2 shows "restart" count increasing

**Diagnosis:**
```bash
# Check memory usage
pm2 describe comrades-whatsapp | grep memory

# Check restart count
pm2 list | grep comrades-whatsapp
```

**Solutions:**
```bash
# 1. Set memory limit and auto-restart
pm2 stop comrades-whatsapp
pm2 delete comrades-whatsapp
pm2 start whatsapp-worker.js \
  --name comrades-whatsapp \
  --max-memory-restart 400M \
  --node-args="--expose-gc"

pm2 save

# 2. Enable garbage collection in code
# Already enabled in whatsapp-worker.js line 177-180

# 3. Monitor memory over time
pm2 monit comrades-whatsapp
```

---

### Issue #6: Production vs Development Session Conflict
**Symptoms:**
- Works in development but not production
- "Session replaced" errors
- Multiple QR codes generated simultaneously

**Diagnosis:**
```bash
# Check which session folder is being used
grep -r "WA_SESSION" .env* backend/

# Check session directory
ls -la backend/.wwebjs_auth/
# Should see: baileys_session (prod) and baileys_session_local (dev)
```

**Solutions:**
```bash
# 1. Ensure correct environment variable
# In production .env:
echo "NODE_ENV=production" >> .env
echo "WA_SESSION_FOLDER=.wwebjs_auth/baileys_session" >> .env

# In local .env.local:
echo "NODE_ENV=development" >> .env.local
echo "WA_SESSION_FOLDER=.wwebjs_auth/baileys_session_local" >> .env.local

# 2. Restart with correct environment
pm2 restart comrades-whatsapp --update-env

# 3. Use different phone numbers for dev vs prod
# Dev: Link test phone (e.g., +254712345678)
# Prod: Link business phone (e.g., +254757588395)
```

---

## 🔧 Advanced Diagnostics

### Check Baileys Package Installation
```bash
# Verify @whiskeysockets/baileys is installed
npm list @whiskeysockets/baileys

# Reinstall if missing or outdated
cd backend
npm install @whiskeysockets/baileys@latest --save
pm2 restart comrades-whatsapp
```

### Check Network Connectivity
```bash
# Test WhatsApp servers accessibility
curl -I https://web.whatsapp.com
# Should return: HTTP/2 200

nc -zv g.whatsapp.net 443
nc -zv g.whatsapp.net 5222
# Both should succeed
```

### Check Node.js Version
```bash
node --version
# Should be >= v16.0.0
# Baileys requires Node.js 16+

# If too old, upgrade:
# Using NVM:
nvm install 18
nvm use 18
pm2 restart comrades-whatsapp
```

### Inspect Session Files
```bash
# Check if session files exist and are valid
ls -lh backend/.wwebjs_auth/baileys_session/
# Should see: creds.json and multiple app-state-sync-key-*.json files

# Check creds.json is not empty
cat backend/.wwebjs_auth/baileys_session/creds.json | jq .
# Should show JSON with noiseKey, signedIdentityKey, etc.

# If corrupted (invalid JSON), delete and restart:
rm -rf backend/.wwebjs_auth/baileys_session/*
pm2 restart comrades-whatsapp
```

---

## 📱 Alternative: Use Pairing Code (Recommended for Headless Servers)

Instead of QR scanning, use an 8-digit pairing code:

### Step 1: Request Pairing Code
```bash
# Via script
node backend/scripts/pair-whatsapp.js 0757588395

# Or via API
curl -X POST http://127.0.0.1:5005/pairing-code \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"0757588395"}'

# Response: {"success":true,"pairingCode":"ABCD-1234"}
```

### Step 2: Enter Code in WhatsApp App
1. Open WhatsApp on your phone
2. Go to **Settings → Linked Devices**
3. Tap **"Link a Device"**
4. Tap **"Link with phone number instead"**
5. Enter the 8-digit code (e.g., ABCD-1234)
6. Wait for confirmation

### Step 3: Verify Connection
```bash
curl http://127.0.0.1:5005/status
# Should show: "status":"ready", "isReady":true
```

---

## 🎯 Production Checklist

Before deploying to production, verify:

- [ ] PM2 process running: `pm2 list | grep comrades-whatsapp`
- [ ] Worker accessible: `curl http://127.0.0.1:5005/health`
- [ ] Correct environment: `echo $NODE_ENV` → production
- [ ] Session directory exists: `ls backend/.wwebjs_auth/baileys_session`
- [ ] Correct permissions: `ls -la backend/.wwebjs_auth/`
- [ ] Server time correct: `date`
- [ ] Outbound HTTPS allowed: `sudo ufw status`
- [ ] PM2 startup configured: `pm2 startup` and `pm2 save`
- [ ] Memory limit set: `pm2 describe comrades-whatsapp | grep "max memory"`
- [ ] Logs rotating: `pm2 install pm2-logrotate`

---

## 📊 Quick Test Script

Save this as `test-whatsapp.sh`:

```bash
#!/bin/bash
echo "=== WhatsApp Worker Diagnostics ==="
echo ""

echo "1. PM2 Process Status:"
pm2 list | grep whatsapp || echo "   ❌ Worker not found in PM2"
echo ""

echo "2. Worker Health:"
curl -s http://127.0.0.1:5005/health | jq . || echo "   ❌ Worker not responding"
echo ""

echo "3. WhatsApp Status:"
curl -s http://127.0.0.1:5005/status | jq '{isReady, status, uptime, memoryMb}' || echo "   ❌ Cannot get status"
echo ""

echo "4. Session Directory:"
ls -lh backend/.wwebjs_auth/baileys_session/ 2>/dev/null | wc -l || echo "   ❌ Session dir missing"
echo ""

echo "5. Recent Logs (last 10 lines):"
pm2 logs comrades-whatsapp --lines 10 --nostream 2>/dev/null || echo "   ❌ Cannot read logs"
echo ""

echo "=== Diagnostics Complete ==="
```

Run with:
```bash
chmod +x test-whatsapp.sh
./test-whatsapp.sh
```

---

## 🆘 Emergency Recovery

If nothing works, do a complete reset:

```bash
# 1. Stop worker
pm2 stop comrades-whatsapp

# 2. Delete all sessions
rm -rf backend/.wwebjs_auth/baileys_session/*
rm -rf backend/.wwebjs_auth/baileys_session_local/*

# 3. Delete PM2 process
pm2 delete comrades-whatsapp

# 4. Reinstall dependencies
cd backend
npm install @whiskeysockets/baileys@latest --save

# 5. Start fresh
pm2 start whatsapp-worker.js --name comrades-whatsapp --max-memory-restart 400M

# 6. Wait for QR or request pairing code
sleep 10
curl http://127.0.0.1:5005/status | jq .

# 7. Save PM2 config
pm2 save
```

---

## 📞 Support Information

If issue persists after trying all solutions:

1. Capture full diagnostic output:
```bash
./test-whatsapp.sh > whatsapp-diag-$(date +%Y%m%d).txt
pm2 logs comrades-whatsapp --lines 500 >> whatsapp-diag-$(date +%Y%m%d).txt
```

2. Include this information:
   - Node.js version: `node --version`
   - PM2 version: `pm2 --version`
   - OS: `uname -a`
   - WhatsApp app version (from phone)
   - Exact error message from logs

3. Check Baileys GitHub issues:
   https://github.com/WhiskeySockets/Baileys/issues

---

## ✅ Success Indicators

You know it's working when:
- ✅ PM2 shows: `comrades-whatsapp | online`
- ✅ Status returns: `"status":"ready"`, `"isReady":true`
- ✅ No "Connection closed" in logs for >5 minutes
- ✅ Test message sends successfully:
```bash
curl -X POST http://127.0.0.1:5005/send \
  -H "Content-Type: application/json" \
  -d '{"to":"254712345678","message":"Test from Comrades360"}'
```
- ✅ Memory stays under 300MB: `pm2 monit`
