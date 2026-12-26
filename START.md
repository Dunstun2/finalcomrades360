# 🚀 Quick Start Guide

## 🔴 If You Get "Port Already In Use" Error

### Step 1: Stop Everything
In your terminal where `npm run dev` is running:
```
Press Ctrl+C
```

### Step 2: Kill All Node Processes
Run this command:
```powershell
taskkill /F /IM node.exe /T
```

Or use the kill-ports script:
```powershell
.\kill-ports.ps1
```

### Step 3: Wait a Few Seconds
```powershell
# Wait 5 seconds for ports to be released
timeout /t 5
```

### Step 4: Start Fresh
```bash
npm run dev
```

---

## ✅ Normal Start

Just run:
```bash
npm run dev
```

This starts:
- ✅ Frontend: http://localhost:4500
- ✅ Backend: Port 6001
- ✅ WhatsApp: Port 5005

---

## 🎯 Test Voucher Redemption

### In Development:
1. Admin Panel → Voucher Management
2. Click resend on any voucher
3. Link will be: `http://localhost:4500/vouchers/redeem?code=...`

### In Production:
1. Same steps
2. Link will be: `https://comrades360.shop/vouchers/redeem?code=...`

The system automatically uses the correct URL based on `FRONTEND_URL` in `.env`!

---

## 🔧 Environment Configuration

### Development (.env):
```env
FRONTEND_URL=http://localhost:4500
```

### Production (.env.production):
```env
FRONTEND_URL=https://comrades360.shop
```

---

## 💡 Quick Commands

```bash
# Start everything
npm run dev

# Kill all Node processes
taskkill /F /IM node.exe /T

# Check what's using port 6001
netstat -ano | findstr :6001

# Kill specific port (if needed)
# 1. Find PID: netstat -ano | findstr :6001
# 2. Kill it: taskkill /F /PID [PID_NUMBER]
```

---

## 🎉 Everything Working?

You should see:
- ✅ Frontend running on 4500
- ✅ Backend running on 6001
- ✅ WhatsApp connected
- ✅ No error messages

Ready to test the voucher redemption feature!
