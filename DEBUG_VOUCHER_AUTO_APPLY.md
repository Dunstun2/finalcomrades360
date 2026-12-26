# Debug Guide: Voucher Auto-Apply Not Working

## Changes Just Applied

### Problem Identified
1. **Timing Issue**: `handleApplyVoucher` was being called before component fully initialized
2. **SessionStorage Cleared Too Early**: Flags were cleared before voucher was actually applied
3. **Missing Dependency**: `voucherCodeInput` wasn't tracked in useEffect dependencies

### Fixes Applied

#### Fix 1: Added Debug Logging
```javascript
console.log('🔍 [Auto-Apply Check]', {
  loadingPaymentMethods,
  appliedVoucher: !!appliedVoucher,
  autoApply,
  pendingCode,
  preferredMethod,
  availablePaymentMethodsCount: availablePaymentMethods.length
});
```

#### Fix 2: Delayed handleApplyVoucher Call
```javascript
// Use setTimeout to ensure state is updated first
setTimeout(() => {
  handleApplyVoucher(pendingCode);
}, 100);
```

#### Fix 3: Clear SessionStorage After Success
```javascript
// In handleVerifyVoucherOtp, after successful verification:
sessionStorage.removeItem('autoApplyVoucher');
sessionStorage.removeItem('pendingVoucherCode');
sessionStorage.removeItem('preferredPaymentMethod');
console.log('✅ Voucher applied successfully, session flags cleared');
```

#### Fix 4: Added Check for voucherCodeInput
```javascript
// Only auto-apply if voucher code input is not already set
if (autoApply === 'true' && pendingCode && !appliedVoucher && !voucherCodeInput) {
  // ... apply voucher
}
```

---

## Step-by-Step Testing Instructions

### Step 1: Clear Browser Cache & Storage
```javascript
// Open DevTools (F12) → Console, run:
sessionStorage.clear();
localStorage.clear();
location.reload();
```

### Step 2: Open Redemption Page
```
http://localhost:4500/vouchers/redeem?code=COM-VIP-J5BL-HE3M
```

**Expected**:
- Page loads with voucher code
- Shows voucher balance (if validation succeeds)

### Step 3: Check SessionStorage (Before Click)
```javascript
// In Console:
console.log('Before click:', {
  autoApply: sessionStorage.getItem('autoApplyVoucher'),
  pendingCode: sessionStorage.getItem('pendingVoucherCode'),
  preferredMethod: sessionStorage.getItem('preferredPaymentMethod')
});
// Should show: all null
```

### Step 4: Click "Go to Checkout"
**Expected Console Logs**:
```
(From redemption page - before navigation)
No specific logs

(After navigation to checkout - in browser console)
🔍 [Auto-Apply Check] { 
  loadingPaymentMethods: true, 
  appliedVoucher: false, 
  autoApply: "true", 
  pendingCode: "COM-VIP-J5BL-HE3M", 
  preferredMethod: "voucher",
  availablePaymentMethodsCount: 0
}
⏳ Waiting for payment methods to load...

(After payment methods load)
🔍 [Auto-Apply Check] { 
  loadingPaymentMethods: false, 
  appliedVoucher: false, 
  autoApply: "true", 
  pendingCode: "COM-VIP-J5BL-HE3M", 
  preferredMethod: "voucher",
  availablePaymentMethodsCount: 3
}
🎫 Auto-applying voucher from redemption page: COM-VIP-J5BL-HE3M
```

### Step 5: Check Voucher Section
**Expected UI**:
- Voucher code input field should show: `COM-VIP-J5BL-HE3M`
- OTP verification UI should appear
- Message: "A 6-digit code was sent to [phone] via WhatsApp/SMS"

### Step 6: Enter OTP
**What to do**:
1. Check your phone for OTP (WhatsApp or SMS)
2. Enter the 6-digit code
3. Click "Verify & Apply"

**Expected Console Logs**:
```
✅ Voucher applied successfully, session flags cleared
```

**Expected UI**:
- Alert: "Voucher successfully verified and applied to your order!"
- Shows: "✅ Voucher Applied: COM-VIP-J5BL-HE3M"
- Shows: "Amount Deducted from Voucher: KES XXX"
- Shows: "Remaining Voucher Balance: KES XXX"

### Step 7: Check SessionStorage (After Verification)
```javascript
// In Console:
console.log('After verification:', {
  autoApply: sessionStorage.getItem('autoApplyVoucher'),
  pendingCode: sessionStorage.getItem('pendingVoucherCode'),
  preferredMethod: sessionStorage.getItem('preferredPaymentMethod')
});
// Should show: all null (cleared after success)
```

### Step 8: Check Payment Method
**If order is FULLY covered by voucher**:
```
Expected Console Log:
💳 Auto-selecting voucher payment method (order fully covered)

Expected UI:
- Payment method automatically set to "voucher"
- Shows: "This order is 100% covered by your voucher!"
```

**If order is PARTIALLY covered**:
```
Expected Console Log:
💳 User came from voucher redemption page, keeping payment method flexible

Expected UI:
- Shows remaining balance to pay
- Payment method options displayed (Cash on Delivery, M-Pesa, etc.)
- User can select how to pay remaining amount
```

---

## Troubleshooting

### Issue 1: Console shows "⏳ Waiting for payment methods to load..." forever
**Diagnosis**: Payment methods API not responding

**Check**:
```javascript
// In Console:
fetch('/api/payment-methods/available?scope=marketplace&amount=0')
  .then(r => r.json())
  .then(d => console.log('Payment methods:', d));
```

**Solution**: 
- Check backend is running on port 6001
- Verify payment methods are configured in admin panel

---

### Issue 2: OTP not sent
**Diagnosis**: WhatsApp/SMS service not working

**Check Backend Logs**:
```bash
# Should see logs like:
"Sending OTP via WhatsApp to..."
"OTP sent successfully"
```

**Solution**:
- Check WhatsApp connection status
- Verify SMS sender ID is valid
- Check `.env` for notification settings

---

### Issue 3: SessionStorage not set on redemption page
**Diagnosis**: JavaScript error on redemption page

**Check Console** (on redemption page):
```javascript
console.log('Voucher code from URL:', new URLSearchParams(window.location.search).get('code'));
```

**Manual Test**:
```javascript
// Set manually and navigate
sessionStorage.setItem('autoApplyVoucher', 'true');
sessionStorage.setItem('pendingVoucherCode', 'COM-VIP-J5BL-HE3M');
sessionStorage.setItem('preferredPaymentMethod', 'voucher');
window.location.href = '/checkout?scope=products';
```

---

### Issue 4: handleApplyVoucher not defined
**Diagnosis**: Function called before component renders

**Check**: This should now be fixed with `setTimeout()` wrapper

**Verify**:
```javascript
// In checkout page console:
console.log('handleApplyVoucher exists:', typeof handleApplyVoucher);
// Should be: "function"
```

---

### Issue 5: Cart is empty when navigating to checkout
**Diagnosis**: User needs to add items first

**Solution**:
1. Click "Start Shopping" instead of "Go to Checkout"
2. Add items to cart
3. Then go to checkout
4. Voucher should still auto-apply

---

## Manual Testing Workflow

If auto-apply still doesn't work, test manually:

### Step 1: Navigate to checkout with cart
```
http://localhost:4500/checkout?scope=products
```

### Step 2: Manually enter voucher code
In the voucher section, type: `COM-VIP-J5BL-HE3M`

### Step 3: Click "Apply Voucher"
Should trigger OTP request

### Step 4: Enter OTP and verify
Should apply voucher successfully

**If manual application works but auto-apply doesn't**:
- Issue is with the auto-apply logic
- Check console logs carefully
- Verify sessionStorage is set before navigation

---

## Console Commands for Debugging

### Check Current State
```javascript
// Run in checkout page console:
console.log('=== CHECKOUT DEBUG ===');
console.log('SessionStorage:', {
  autoApply: sessionStorage.getItem('autoApplyVoucher'),
  pendingCode: sessionStorage.getItem('pendingVoucherCode'),
  preferredMethod: sessionStorage.getItem('preferredPaymentMethod')
});
console.log('React State (inspect in React DevTools)');
```

### Force Trigger Auto-Apply
```javascript
// Set flags and reload
sessionStorage.setItem('autoApplyVoucher', 'true');
sessionStorage.setItem('pendingVoucherCode', 'COM-VIP-J5BL-HE3M');
sessionStorage.setItem('preferredPaymentMethod', 'voucher');
location.reload();
```

### Monitor useEffect Calls
```javascript
// In Checkout.jsx, temporarily add at the top of component:
console.log('=== CHECKOUT RENDER ===');
```

---

## Expected Complete Flow Logs

When everything works, you should see this in console:

```
# On redemption page:
(no specific logs)

# After clicking "Go to Checkout":
=== CHECKOUT RENDER ===
🔍 [Auto-Apply Check] { loadingPaymentMethods: true, ... }
⏳ Waiting for payment methods to load...

# After payment methods load:
🔍 [Auto-Apply Check] { loadingPaymentMethods: false, ... }
🎫 Auto-applying voucher from redemption page: COM-VIP-J5BL-HE3M

# After entering OTP:
✅ Voucher applied successfully, session flags cleared

# If full coverage:
💳 Auto-selecting voucher payment method (order fully covered)

# If partial coverage:
💳 User came from voucher redemption page, keeping payment method flexible
```

---

## Files Changed (Latest)

1. **frontend/src/modules/orders/pages/Checkout.jsx**
   - ✅ Added debug logging
   - ✅ Added `setTimeout` wrapper for `handleApplyVoucher`
   - ✅ Moved sessionStorage cleanup to after OTP verification
   - ✅ Added `voucherCodeInput` to useEffect dependencies
   - ✅ Enhanced payment method auto-selection logic

---

## Next Steps

1. **Clear browser cache**: Ctrl+Shift+Delete (Chrome) or Ctrl+Shift+R (Firefox)
2. **Restart dev servers**: `.\kill-and-start.bat`
3. **Follow Step-by-Step Testing** (above)
4. **Check console logs** at each step
5. **Report which step fails** if issues persist

---

## If Still Not Working

Please provide:
1. **Full console output** from browser DevTools
2. **Screenshot** of redemption page
3. **Screenshot** of checkout page voucher section
4. **Network tab** showing API calls (especially `/api/vouchers/request-redemption-otp`)
5. **Answer**: Does manual voucher entry work? (Step 2 of Manual Testing Workflow)

This will help identify the exact point of failure.
