# Troubleshooting: Voucher Notification Not Received

## 🔍 Diagnostic Steps

### Step 1: Check Backend Server Logs

After clicking the resend button, check your backend terminal/console for these logs:

```
[VoucherController.resendNotification] Starting resend for voucher ID: 123
[VoucherController.resendNotification] Voucher found: COM-VIP-XXXX, Sending to: +254712345678
[VoucherService.sendVoucherNotifications] Starting notification for voucher: COM-VIP-XXXX
[VoucherService] Target phone: +254712345678, isGift: true
[VoucherService] Message prepared, length: 456 chars
[VoucherService] Attempting to send via WhatsApp to: +254712345678
[Messaging] 🚀 ROUTING: WHATSAPP | TARGET: +254712345678
```

If you see errors in the logs, they will tell us what's wrong.

---

### Step 2: Common Issues & Solutions

#### ❌ Issue 1: "WhatsApp worker is offline"

**Error:**
```
❌ [WhatsApp Worker Error]: WhatsApp Dispatch Failed: connect ECONNREFUSED
```

**Solution:**
You need to start the WhatsApp worker service:

```bash
cd backend
pm2 start whatsapp-worker.js --name comrades-whatsapp
```

Or check if it's configured to use Cloud API instead.

---

#### ❌ Issue 2: "Missing credentials"

**Error:**
```
❌ [Meta WhatsApp] Missing credentials (metaAccessToken or metaPhoneNumberId)
```

**Solution:**
You need to configure WhatsApp messaging. You have two options:

**Option A: Africa's Talking (Easier)**
1. Go to Admin Settings → Messaging Configuration
2. Enter your Africa's Talking credentials
3. Use their WhatsApp Business API

**Option B: Meta Cloud API**
1. Get WhatsApp Business API access from Meta
2. Add credentials to database via Admin Settings

---

#### ❌ Issue 3: "SMS mock mode"

**Log:**
```
⚠️ [SMS MOCK] Credentials missing. To: +254712345678
```

**What This Means:**
The system is running in mock mode (not actually sending messages). This is normal for development.

**To Enable Real SMS:**
1. Verify Africa's Talking credentials in `.env`:
   ```
   AFRICASTALKING_USERNAME=your_username
   AFRICASTALKING_API_KEY=your_api_key
   ```
2. Or configure via Admin Settings

---

#### ❌ Issue 4: "No target phone number"

**Log:**
```
[VoucherService] No target phone number found for voucher: COM-VIP-XXXX
```

**Solution:**
The voucher doesn't have a phone number associated with it.
1. Check the voucher record in admin panel
2. Verify buyer phone or recipient phone is filled
3. If missing, you may need to edit the voucher or issue a new one

---

### Step 3: Check WhatsApp/SMS Configuration

Run this query in your database to check configuration:

```sql
SELECT key, value FROM PlatformConfigs WHERE key IN ('whatsapp_config', 'sms_config');
```

Or check via Admin Panel → Settings → Messaging

---

### Step 4: Test Message Service Directly

You can test if messaging works at all by using the backend console:

```javascript
// In backend directory
node
> const { sendMessage } = require('./utils/messageService');
> sendMessage('+254712345678', 'Test message from Comrades360', 'sms');
```

This will show you exactly what error occurs.

---

## 🔧 Quick Fixes

### Fix 1: Restart Backend Server

Sometimes the server needs a restart after configuration changes:

```bash
# Stop backend
Ctrl+C (in terminal where backend is running)

# Start backend
cd backend
npm start
```

---

### Fix 2: Check Phone Number Format

The system expects Kenyan phone numbers in these formats:
- ✅ `+254712345678`
- ✅ `254712345678`
- ✅ `0712345678`
- ✅ `712345678`

---

### Fix 3: Enable Africa's Talking SMS

If you have Africa's Talking credentials but messages aren't sending:

1. **Check `.env` file** in backend directory:
   ```env
   AFRICASTALKING_USERNAME=your_username_here
   AFRICASTALKING_API_KEY=your_key_here
   AFRICASTALKING_WHATSAPP_CHANNEL=+254XXXXXXXXX
   ```

2. **Verify credentials are correct** at africatalking.com

3. **Check sandbox vs production mode**
   - Sandbox only sends to test numbers
   - Production sends to real numbers

---

### Fix 4: Use SMS as Fallback

If WhatsApp isn't working, the system should automatically fall back to SMS. 

Check logs for:
```
[VoucherService] WhatsApp notification failed, trying SMS
```

If SMS also fails, you'll see:
```
[VoucherService] SMS failed too: [error message]
```

---

## 📋 Checklist Before Resending

Before clicking resend, verify:

- [ ] Backend server is running (node process active)
- [ ] Voucher has a valid phone number
- [ ] Phone number is in correct format
- [ ] Either WhatsApp or SMS is configured
- [ ] You're logged in as admin
- [ ] Browser console shows no errors

---

## 🎯 Expected Behavior When Working

**When you click resend:**

1. ✅ Green success message appears in admin UI
2. ✅ Backend logs show message being sent
3. ✅ Customer receives message within 5-30 seconds
4. ✅ No errors in browser console
5. ✅ No errors in backend logs

**Customer should receive:**
- WhatsApp message (if WhatsApp configured)
- OR SMS message (as fallback)
- With properly formatted voucher code
- In copyable code block format

---

## 🆘 Still Not Working?

### Check These Logs:

1. **Browser Console** (F12 → Console tab)
   - Look for 400/500 errors
   - Check network tab for failed API calls

2. **Backend Terminal**
   - Look for red error messages
   - Check for "Failed to send" messages

3. **Backend Log Files** (if any)
   - `backend/logs/*.log`

---

### Get More Debug Info:

Add this to get detailed information:

1. Click resend
2. Copy the voucher ID from the URL or table
3. Check backend logs for messages containing that voucher code
4. Share the error message you see

---

## 🔄 Workaround: Manual Notification

If automated sending doesn't work, you can manually notify the customer:

1. **Find the voucher code** in admin panel
2. **Copy the code**
3. **Manually send via:**
   - Your personal WhatsApp
   - SMS from your phone
   - Email to customer
   - Phone call

**Message template:**
```
Hi [Customer Name],

Your Comrades360 voucher code is: [CODE]

Balance: KES [AMOUNT]
Valid until: [DATE]

Use it at checkout on https://comrades360.shop

Thank you!
- Comrades360 Team
```

---

## 🛠️ For Developers

### Enable Debug Mode:

Add to `backend/.env`:
```
DEBUG=true
LOG_LEVEL=debug
```

### Test Notification Function Directly:

```javascript
// In backend/test-voucher-notification.js
const voucherService = require('./modules/vouchers/services/voucherService');

const testVoucher = {
  code: 'COM-TEST-1234',
  buyerName: 'Test User',
  buyerPhone: '+254712345678',
  initialValue: 1000,
  currentBalance: 1000,
  purchasePrice: 900,
  applicableScope: 'all',
  expiresAt: new Date('2027-12-31'),
  isGift: false
};

voucherService.sendVoucherNotifications(testVoucher, 'purchase')
  .then(() => console.log('✅ Test notification sent!'))
  .catch(err => console.error('❌ Test failed:', err));
```

Run: `node backend/test-voucher-notification.js`

---

## 📞 Need Help?

If you're still having issues, provide these details:

1. **Backend logs** (copy the error messages)
2. **Browser console errors** (F12 → Console)
3. **Voucher code** you're trying to resend
4. **Phone number** (masked: 0712***678)
5. **Which messaging service** you're using (WhatsApp/SMS/None)

This will help diagnose the exact issue!
