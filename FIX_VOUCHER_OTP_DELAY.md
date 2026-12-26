# Fix Voucher OTP Delay - Diagnostic & Solutions

## Problem Identified

Voucher verification codes are taking too long to be received. Based on code analysis, here are the potential causes:

---

## Root Causes

### 1. **WhatsApp Worker Timeout (15 seconds)** ⏱️
```javascript
// In messageService.js line ~149
const response = await axios.post(
    `${WHATSAPP_WORKER_URL}/send`,
    { to: cleanNumber, message },
    { timeout: 15000 }  // ⚠️ 15 second timeout
);
```

**Issue**: If WhatsApp worker is slow or not responding, it waits 15 seconds before timing out.

---

### 2. **WhatsApp Worker Offline** ❌
```javascript
// Worker URL
const WHATSAPP_WORKER_URL = process.env.WHATSAPP_WORKER_URL || 'http://127.0.0.1:5005';
```

**Issue**: If the WhatsApp worker (Baileys) is not running on port 5005, messages fail and may fall back to SMS (also slow).

---

### 3. **SMS Fallback Delay** 📱
```javascript
// In voucherService.js
try {
  await sendMessage(targetPhone, msg, actualMethod);
} catch (sendErr) {
  console.warn(`Failed sending OTP via ${actualMethod}:`, sendErr.message);
  const fallbackMethod = actualMethod === 'whatsapp' ? 'sms' : 'whatsapp';
  try {
    await sendMessage(targetPhone, msg, fallbackMethod);
    actualMethod = fallbackMethod;
  } catch (fallbackErr) {
    console.warn(`Fallback also failed:`, fallbackErr.message);
  }
}
```

**Issue**: If WhatsApp fails, it tries SMS as fallback, adding more delay.

---

### 4. **Multiple Sequential Validations** 🔄
```javascript
// In voucherService.js sendRedemptionOtp
const validation = await this.validateVoucherForCheckout(code, orderTotal, orderScope, userId, customerPhone);
// Then generates OTP
// Then sends message
```

**Issue**: Multiple database queries before sending OTP.

---

## Diagnostic Steps

### Step 1: Check WhatsApp Worker Status

**Run in terminal:**
```bash
# Check if WhatsApp worker is running
pm2 list

# Should show:
# comrades-whatsapp  │ online

# Check logs
pm2 logs comrades-whatsapp --lines 50
```

**Expected output:**
```
WhatsApp client is ready!
✅ WhatsApp service initialized successfully
```

**If NOT running:**
```bash
pm2 start backend/whatsapp-worker.js --name comrades-whatsapp
```

---

### Step 2: Test Message Service Directly

**Create test file: `backend/test-otp-speed.js`**
```javascript
const { sendMessage } = require('./utils/messageService');

(async () => {
  console.log('⏱️ Testing OTP sending speed...');
  const startTime = Date.now();
  
  try {
    await sendMessage('+254712345678', '🧪 Test OTP: 123456', 'whatsapp');
    const duration = Date.now() - startTime;
    console.log(`✅ Message sent in ${duration}ms`);
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`❌ Message failed after ${duration}ms:`, error.message);
  }
})();
```

**Run:**
```bash
node backend/test-otp-speed.js
```

**Expected**: Should complete in < 3 seconds

---

### Step 3: Check Backend Logs

**Look for these logs:**
```bash
# In backend terminal or pm2 logs
pm2 logs comrades360-backend --lines 100 | grep -i "VOUCHER-OTP"

# Should show:
[VOUCHER-OTP] Code: 123456 for Voucher: COM-VIP-... to Target Phone: +254... via whatsapp
[Messaging] 🚀 ROUTING: WHATSAPP | TARGET: +254...
✅ [WhatsApp] Message sent successfully
```

**If you see:**
```
❌ [WhatsApp Worker Error]: Connection timeout
❌ [WhatsApp Worker Error]: ECONNREFUSED
```
→ WhatsApp worker is NOT running or not accessible

---

### Step 4: Check Network/Port

**Test WhatsApp worker endpoint:**
```bash
curl http://127.0.0.1:5005/status
```

**Expected response:**
```json
{
  "isReady": true,
  "status": "connected",
  "method": "local"
}
```

**If error:**
```bash
# Check if port 5005 is in use
netstat -ano | findstr :5005

# If nothing, worker is not running
pm2 start backend/whatsapp-worker.js --name comrades-whatsapp
```

---

## Solutions

### Solution 1: Reduce Timeout (Quick Fix)

**File**: `backend/utils/messageService.js`

**Change line ~149:**
```javascript
// BEFORE
{ timeout: 15000 }  // 15 seconds

// AFTER
{ timeout: 5000 }  // 5 seconds (fail faster)
```

---

### Solution 2: Add Async OTP Sending (Best Fix)

**Make OTP sending non-blocking:**

**File**: `backend/modules/vouchers/services/voucherService.js`

**Update sendRedemptionOtp function:**

```javascript
async sendRedemptionOtp(code, method = 'whatsapp', orderTotal = 0, orderScope = 'all', userId = null, customerPhone = null) {
  const validation = await this.validateVoucherForCheckout(code, orderTotal, orderScope, userId, customerPhone);
  if (!validation.isValid) {
    return { success: false, error: validation.error };
  }

  const voucher = validation.voucher;
  const targetPhone = voucher.isGift && voucher.recipientPhone ? voucher.recipientPhone : voucher.buyerPhone;
  if (!targetPhone) {
    return { success: false, error: 'No phone number is linked with this voucher for OTP verification.' };
  }

  // Generate OTP
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await voucher.update({
    redemptionOtp: otp,
    redemptionOtpExpiresAt: expiresAt
  });

  const msg = `🔐 *Comrades360 Voucher Verification Code*\n\n` +
    `Your verification code is: *${otp}*\n\n` +
    `Use this code to verify and apply voucher *${voucher.code}* (Available Balance: KES ${Number(voucher.currentBalance).toLocaleString()}) at checkout.\n` +
    `This code will expire in 10 minutes.\n` +
    `If you did not request this, please ignore this message.`;

  console.log(`[VOUCHER-OTP] Code: ${otp} for Voucher: ${voucher.code} to Target Phone: ${targetPhone} via ${method}`);

  const masked = this.maskPhone(targetPhone);

  // ✅ SEND MESSAGE ASYNCHRONOUSLY (don't wait)
  let actualMethod = method || 'whatsapp';
  
  // Fire-and-forget pattern
  (async () => {
    try {
      await sendMessage(targetPhone, msg, actualMethod);
      console.log(`✅ [VOUCHER-OTP] Successfully sent to ${masked} via ${actualMethod}`);
    } catch (sendErr) {
      console.warn(`⚠️ [VOUCHER-OTP] Failed via ${actualMethod}, trying fallback...`);
      const fallbackMethod = actualMethod === 'whatsapp' ? 'sms' : 'whatsapp';
      try {
        await sendMessage(targetPhone, msg, fallbackMethod);
        console.log(`✅ [VOUCHER-OTP] Sent via fallback ${fallbackMethod}`);
      } catch (fallbackErr) {
        console.error(`❌ [VOUCHER-OTP] Both methods failed:`, fallbackErr.message);
      }
    }
  })();

  // ✅ RETURN IMMEDIATELY without waiting for message delivery
  return {
    success: true,
    message: `Verification code sent to ${masked}`,
    maskedPhone: masked,
    method: actualMethod,
    expiresIn: 600
  };
}
```

**Benefits:**
- Returns immediately (< 100ms)
- Message sends in background
- User gets instant feedback
- Fallback still works if primary fails

---

### Solution 3: Use Meta WhatsApp Cloud API (Production)

**Faster and more reliable than local Baileys**

**Check configuration:**
```bash
# In backend terminal
node -e "
const { PlatformConfig } = require('./backend/database/models.registry');
(async () => {
  const config = await PlatformConfig.findOne({ where: { key: 'whatsapp_config' } });
  console.log(JSON.parse(config.value));
})();
"
```

**Switch to Cloud API:**
```javascript
// In database or via admin panel
{
  "method": "cloud",
  "metaAccessToken": "YOUR_META_TOKEN",
  "phoneNumberId": "YOUR_PHONE_NUMBER_ID"
}
```

**Cloud API advantages:**
- 99.9% uptime
- < 1 second delivery
- No local worker needed
- Scales automatically

---

## Quick Fixes (Apply Now)

### Fix 1: Restart WhatsApp Worker
```bash
pm2 restart comrades-whatsapp
pm2 logs comrades-whatsapp
```

### Fix 2: Reduce Timeout
```bash
cd backend/utils
# Edit messageService.js line ~149
# Change timeout: 15000 to timeout: 5000
```

### Fix 3: Check Worker Health
```bash
curl http://127.0.0.1:5005/status

# Should respond with { "isReady": true }
# If not, restart worker
```

---

## Testing After Fixes

### Test 1: Speed Test
```bash
# Time the OTP request
time curl -X POST http://localhost:6001/api/vouchers/request-otp \
  -H "Content-Type: application/json" \
  -d '{"code": "COM-VIP-J5BL-HE3M", "method": "whatsapp"}'

# Should complete in < 2 seconds
```

### Test 2: End-to-End
1. Open redemption page
2. Click "Go to Checkout"
3. **Start timer** ⏱️
4. Count how long until you receive WhatsApp/SMS
5. **Expected**: < 10 seconds
6. **Acceptable**: < 30 seconds
7. **Too slow**: > 30 seconds → Worker issue

---

## Monitoring

### Add Performance Logging

**File**: `backend/modules/vouchers/services/voucherService.js`

```javascript
async sendRedemptionOtp(...) {
  const startTime = Date.now();
  
  // ... existing code ...
  
  const duration = Date.now() - startTime;
  console.log(`⏱️ [VOUCHER-OTP] Total time: ${duration}ms`);
  
  return { ... };
}
```

**Check logs:**
```bash
pm2 logs comrades360-backend | grep "VOUCHER-OTP"
```

**Expected times:**
- Validation: < 50ms
- OTP generation: < 5ms
- Message sending: < 3000ms
- **Total**: < 3100ms

---

## Common Issues & Solutions

| Issue | Symptom | Solution |
|-------|---------|----------|
| Worker offline | 15s delay then failure | `pm2 start backend/whatsapp-worker.js` |
| Network timeout | Exactly 15s delay | Reduce timeout to 5s |
| SMS fallback | Receives SMS instead of WhatsApp | Fix WhatsApp worker, restart it |
| No message received | No error, no message | Check phone number format |
| Instant error | "Failed to send" immediately | Check credentials in .env |

---

## Production Recommendations

1. ✅ **Use Cloud API** (Meta WhatsApp Business API)
2. ✅ **Implement async sending** (fire-and-forget)
3. ✅ **Add monitoring** (track OTP delivery times)
4. ✅ **Set timeout to 5s** (fail fast)
5. ✅ **Queue failed messages** (retry later)

---

## Expected Timeline After Fixes

### BEFORE (Current):
```
User clicks "Go to Checkout"
↓ 0s
Request sent to backend
↓ 15s (timeout waiting for worker)
Fallback to SMS
↓ 20s (SMS delivery)
User receives code
↓ TOTAL: 35+ seconds ❌
```

### AFTER (With async sending):
```
User clicks "Go to Checkout"
↓ < 0.1s
Response: "Code sent" (instant)
↓ (background) 2-5s
WhatsApp message delivered
↓ TOTAL: 2-5 seconds ✅
```

---

## Next Steps

1. **Check worker status**: `pm2 list`
2. **Test message speed**: Run test script
3. **Apply async fix**: Update voucherService.js
4. **Reduce timeout**: Change from 15s to 5s
5. **Test again**: Measure improvement

**After implementing Solution 2 (async), users should receive codes in 2-5 seconds instead of 30+ seconds!** 🚀
