# Voucher Auto-Apply Testing Script

## Quick Test Commands

### 1. Start Development Servers
```bash
# Kill any running Node processes and start fresh
.\kill-and-start.bat

# Or manually:
taskkill /F /IM node.exe /T
npm run dev
```

### 2. Test URLs

#### Development:
- **Redemption Page**: http://localhost:4500/vouchers/redeem?code=COM-VIP-J5BL-HE3M
- **Checkout Page**: http://localhost:4500/checkout?scope=products
- **Cart Page**: http://localhost:4500/cart?scope=products

#### Production:
- **Redemption Page**: https://comrades360.shop/vouchers/redeem?code=COM-VIP-J5BL-HE3M
- **Checkout Page**: https://comrades360.shop/checkout?scope=products

---

## Test Scenarios

### Scenario 1: Full Auto-Apply Flow ✅
**Steps**:
1. Click WhatsApp link: `http://localhost:4500/vouchers/redeem?code=YOUR-CODE`
2. Verify voucher details load
3. Click "Copy Code" → verify clipboard
4. Click "Continue to Checkout"
5. **Expected**: 
   - Voucher code pre-filled
   - Auto-validation triggered
   - OTP sent to user's phone
6. Enter OTP → verify voucher applied
7. Check balance deduction displayed
8. Place order

**Console Logs to Watch**:
```javascript
// Should see in browser console:
"🎫 Auto-applying voucher from redemption page: COM-VIP-XXXX-YYYY"
```

---

### Scenario 2: Partial Payment (Top-Up Required) ✅
**Setup**: Use voucher with balance < cart total (e.g., KES 500 voucher, KES 1,750 order)

**Steps**:
1. Apply voucher at checkout
2. **Expected Display**:
   ```
   🎟️ Voucher Applied (COM-VIP-XXXX-YYYY): -KES 500
   Remaining Balance to Pay: KES 1,250
   
   Please select how you want to pay the remaining KES 1,250
   ```
3. Select payment method (Cash on Delivery / M-Pesa / Wallet)
4. Place order
5. **Backend Validation**: 
   - Order total: KES 1,750
   - Voucher deduction: -KES 500
   - Amount to pay: KES 1,250

---

### Scenario 3: Full Coverage (No Payment Required) ✅
**Setup**: Use voucher with balance >= cart total (e.g., KES 2,000 voucher, KES 1,500 order)

**Steps**:
1. Apply voucher at checkout
2. **Expected Display**:
   ```
   ✅ This order is 100% covered by your voucher!
   No extra payment required.
   ```
3. Payment method selection should be hidden or disabled
4. Place Order button: "Place Order (Fully Covered by Voucher)"
5. Order should complete without additional payment

---

### Scenario 4: SessionStorage Verification 🔍
**Browser DevTools (F12) → Application → Session Storage**:

**Before clicking "Continue to Checkout"**:
```javascript
// Should NOT exist yet
sessionStorage.getItem('autoApplyVoucher') // null
sessionStorage.getItem('pendingVoucherCode') // null
```

**After clicking "Continue to Checkout"**:
```javascript
// Should be set
sessionStorage.getItem('autoApplyVoucher') // "true"
sessionStorage.getItem('pendingVoucherCode') // "COM-VIP-XXXX-YYYY"
sessionStorage.getItem('preferredPaymentMethod') // "voucher"
```

**After voucher applied at checkout**:
```javascript
// Should be cleared
sessionStorage.getItem('autoApplyVoucher') // null
sessionStorage.getItem('pendingVoucherCode') // null
sessionStorage.getItem('preferredPaymentMethod') // null
```

---

## API Testing with cURL

### Test Voucher Validation
```bash
curl -X POST http://localhost:6001/api/vouchers/validate \
  -H "Content-Type: application/json" \
  -d '{
    "code": "COM-VIP-J5BL-HE3M"
  }'
```

**Expected Response**:
```json
{
  "success": true,
  "data": {
    "code": "COM-VIP-J5BL-HE3M",
    "balance": 500,
    "currentBalance": 500,
    "status": "active",
    "remainingBalance": 500,
    "expiresAt": "2027-12-31T23:59:59.000Z"
  }
}
```

### Test OTP Request
```bash
curl -X POST http://localhost:6001/api/vouchers/request-redemption-otp \
  -H "Content-Type: application/json" \
  -d '{
    "code": "COM-VIP-J5BL-HE3M",
    "method": "whatsapp",
    "orderTotal": 1750,
    "orderScope": "products",
    "customerPhone": "0712345678"
  }'
```

### Test OTP Verification
```bash
curl -X POST http://localhost:6001/api/vouchers/verify-redemption-otp \
  -H "Content-Type: application/json" \
  -d '{
    "code": "COM-VIP-J5BL-HE3M",
    "otp": "123456",
    "orderTotal": 1750,
    "orderScope": "products"
  }'
```

---

## Debugging Checklist

### If Auto-Apply Doesn't Work:
1. ✅ Check browser console for errors
2. ✅ Verify sessionStorage is set (DevTools → Application)
3. ✅ Check if voucher code is valid via API test
4. ✅ Ensure `handleApplyVoucher` function exists in Checkout.jsx
5. ✅ Verify backend is running on port 6001
6. ✅ Check if `appliedVoucher` state is null (should trigger useEffect)

### If Balance Deduction Doesn't Show:
1. ✅ Check `voucherCoverageAmount` calculation in console
2. ✅ Verify `appliedVoucher` object has `balance` property
3. ✅ Check `scopedSummary.total` is calculated correctly
4. ✅ Inspect React DevTools → Checkout component state

### If Payment Logic Fails:
1. ✅ Verify `finalPayableTotal` calculation
2. ✅ Check payment method availability API response
3. ✅ Ensure voucher code is attached to order payload
4. ✅ Check backend logs for validation errors

---

## Browser Console Debug Commands

### Check SessionStorage
```javascript
// Run in browser console
console.log('Auto Apply:', sessionStorage.getItem('autoApplyVoucher'));
console.log('Pending Code:', sessionStorage.getItem('pendingVoucherCode'));
console.log('Payment Method:', sessionStorage.getItem('preferredPaymentMethod'));
```

### Manual SessionStorage Set (for testing)
```javascript
// Manually trigger auto-apply
sessionStorage.setItem('autoApplyVoucher', 'true');
sessionStorage.setItem('pendingVoucherCode', 'COM-VIP-J5BL-HE3M');
sessionStorage.setItem('preferredPaymentMethod', 'voucher');

// Then refresh checkout page
window.location.reload();
```

### Clear SessionStorage
```javascript
// Reset for clean test
sessionStorage.removeItem('autoApplyVoucher');
sessionStorage.removeItem('pendingVoucherCode');
sessionStorage.removeItem('preferredPaymentMethod');
```

---

## Expected User Experience

### Visual Flow:
1. 📱 **WhatsApp**: User receives message with link
2. 🌐 **Redemption Page**: Shows voucher code + balance + copy button
3. 🛒 **Checkout Page**: Voucher pre-filled + auto-validated
4. 🔐 **OTP Verification**: User enters code from phone
5. ✅ **Applied**: Shows deduction + remaining balance
6. 💳 **Payment**: User selects top-up method (if needed)
7. 📦 **Order Placed**: Success message + order confirmation

### Timing:
- WhatsApp notification: **Instant**
- Page load: **< 1 second**
- API validation: **< 500ms**
- OTP delivery: **< 10 seconds**
- Order placement: **< 2 seconds**

---

## Success Metrics

### Must Pass:
- ✅ Redemption link opens correct page
- ✅ Voucher code copies to clipboard
- ✅ Auto-apply triggers on checkout load
- ✅ OTP is sent to user's phone
- ✅ Balance deduction displays correctly
- ✅ Top-up payment options shown when needed
- ✅ Order completes successfully
- ✅ SessionStorage cleared after apply

### Nice to Have:
- ⚡ All API calls < 500ms
- 📱 Mobile responsive design
- 🔄 Smooth transitions/animations
- 📊 Analytics tracking
- 🔔 Success notifications

---

## Common Test Vouchers

### For Testing (if you have these in your database):
```
Full Coverage:
- Code: COM-VIP-FULL-5000
- Balance: KES 5,000
- Use for: Orders < KES 5,000

Partial Coverage:
- Code: COM-VIP-PART-500
- Balance: KES 500
- Use for: Orders > KES 500

Expired:
- Code: COM-VIP-EXPIRED
- Balance: KES 1,000
- Status: Expired (should fail validation)
```

---

## Production Deployment Checklist

Before deploying to production:
- [ ] Update `.env.production` with correct `FRONTEND_URL`
- [ ] Test WhatsApp notifications with production URL
- [ ] Verify HTTPS works for redemption links
- [ ] Check mobile responsiveness
- [ ] Test with real user phone numbers
- [ ] Enable error tracking (Sentry/LogRocket)
- [ ] Set up monitoring for failed OTP deliveries
- [ ] Document support processes for voucher issues

---

## Support Documentation

### For Customer Support Team:

**Issue**: User didn't receive voucher link
**Solution**: 
1. Check WhatsApp connection status
2. Verify user's phone number is correct
3. Resend notification manually
4. Provide direct link: `https://comrades360.shop/vouchers/redeem?code=USER-CODE`

**Issue**: Auto-apply not working
**Solution**:
1. User can manually enter code at checkout
2. Click "Apply Voucher" button
3. Enter OTP when prompted
4. Code should work same as auto-apply

**Issue**: Voucher shows as invalid
**Solution**:
1. Check voucher status in admin panel
2. Verify expiry date
3. Check if already fully redeemed
4. Confirm balance > 0

---

## 🎉 Ready to Test!

Run these commands to start:
```bash
cd c:\Users\user\Desktop\Github-Projects\finalcomrades360
.\kill-and-start.bat
```

Then navigate to:
```
http://localhost:4500/vouchers/redeem?code=COM-VIP-J5BL-HE3M
```

**Good luck with testing!** 🚀
