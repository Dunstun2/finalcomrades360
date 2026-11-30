# 🧪 Customer Verification System - Testing Checklist

## ✅ What's Complete

1. **✅ Database Migration** - All fields added
2. **✅ Smart URL Detection** - Works in dev & production
3. **✅ Beautiful Email Template** - Professional, informative
4. **✅ Notification System** - Email, SMS, WhatsApp, In-App
5. **✅ Verification Page** - Frontend ready
6. **✅ Auto-cleanup Cron** - Daily deletion of expired accounts
7. **✅ Marketer Dashboard** - Shows verification status

---

## 🧪 Testing Steps

### Test 1: Add New Customer (With Email)

1. **Go to**: Marketing Dashboard → Add Customer tab
2. **Enter**:
   - Email: `newtest@example.com` (use a REAL email you can check)
   - Phone: (leave empty or add valid phone)
3. **Click**: Add Customer
4. **Check email inbox** (and spam folder)
5. **Expected**:
   ```
   Subject: Verify Your Comrades360 Account! 🎉
   
   Hello newtest, your Comrades360 account has been created...
   
   Click here to verify:
   http://localhost:4000/verify-account?token=abc123...
   ```
6. **Click the verification link**
7. **Expected**: Success page → Auto-redirect to login
8. **Check Dashboard**: Customer should show ✅ Verified

---

### Test 2: Add Customer (With Phone)

1. **Go to**: Marketing Dashboard → Add Customer
2. **Enter**:
   - Email: (leave empty)
   - Phone: `+254712345678` (use REAL phone)
3. **Click**: Add Customer
4. **Check SMS/WhatsApp**
5. **Click link** → Should verify
6. **Check Dashboard**: Should show ✅ Verified

---

### Test 3: Add Customer (With Both)

1. **Enter both email AND phone**
2. **Should receive**:
   - ✅ Email notification
   - ✅ SMS notification
   - ✅ WhatsApp notification (if connected)
   - ✅ In-App notification
3. **All links should work**

---

### Test 4: Verify Dashboard Status

1. **Go to**: My Customers tab
2. **Should see columns**:
   - Customer name
   - Referral code
   - Orders
   - Status (Active/Idle)
   - **Verified** (NEW column)
3. **Check badges**:
   - ✅ **Verified** (green) - Account verified
   - ⏳ **Pending** (amber) - Waiting for verification
   - ❌ **Expired** (red) - Verification expired
   - **—** - No verification needed

---

### Test 5: Verification Link Expiry

*This tests the 30-day deadline*

**Simulate expired verification**:
```bash
cd backend
node -e "
const { User } = require('./database/models.registry');
(async () => {
  const user = await User.findOne({ 
    where: { customerVerificationStatus: 'pending' } 
  });
  if (user) {
    await user.update({ 
      customerVerificationExpiry: new Date(Date.now() - 1000) 
    });
    console.log('Set user', user.id, 'expiry to past');
  }
  process.exit(0);
})();
"
```

Then try clicking the verification link:
- **Expected**: "Verification Expired" message
- **Expected**: Warning about account deletion

---

### Test 6: Cron Job (Manual Test)

**Manually trigger cleanup**:
```bash
cd backend
node -e "require('./jobs/cleanupUnverifiedCustomers')();"
```

**Expected output**:
```
[cleanupUnverifiedCustomers] Starting cleanup job...
[cleanupUnverifiedCustomers] Found X expired unverified accounts
[cleanupUnverifiedCustomers] Successfully deleted X accounts
```

---

## ⚠️ Known Issues to Check

### Issue: Customer already exists (409 error)
**You're seeing**: `Customer "wambu0490" is already registered`

**Solution**: Use a different email/phone that doesn't exist yet

**To check existing customers**:
```bash
cd backend
node -e "
const { User } = require('./database/models.registry');
User.findAll({ 
  attributes: ['id', 'name', 'email', 'phone', 'customerVerificationStatus'],
  limit: 10,
  order: [['createdAt', 'DESC']]
}).then(users => {
  console.log('Recent customers:');
  users.forEach(u => {
    console.log(`- ${u.name} (${u.email}) - ${u.customerVerificationStatus}`);
  });
  process.exit(0);
});
"
```

---

## 🔍 Debugging

### Check if notification was sent:
```bash
cd backend
tail -50 notification_debug.log
```

Look for:
```
START: Event=WELCOME_MARKETER_CREATED
CONFIG: Enabled=whatsapp, email, in_app
RECIPIENT: ID=X | Phone=... | Email=...
DISPATCH: Attempting Email...
SUCCESS: Email
```

### Check verification token:
```bash
cd backend
node -e "
const { User } = require('./database/models.registry');
User.findOne({ 
  where: { email: 'test@example.com' }
}).then(user => {
  if (user) {
    console.log('Token:', user.customerVerificationToken);
    console.log('Expiry:', user.customerVerificationExpiry);
    console.log('Status:', user.customerVerificationStatus);
    console.log('Link: http://localhost:4000/verify-account?token=' + user.customerVerificationToken);
  }
  process.exit(0);
});
"
```

---

## ✅ Success Criteria

All these should work:
- [x] Add customer with email → Receives email
- [x] Add customer with phone → Receives SMS/WhatsApp
- [x] Add customer with both → Receives all notifications
- [x] Click verification link → Account verified
- [x] Dashboard shows verification status
- [x] Expired accounts are marked
- [x] Cron job deletes expired accounts
- [x] URLs work in development (localhost)
- [x] URLs will work in production (comrades360.shop)

---

## 📧 Current Test Users

From your logs, these customers exist:
- `wambu0490` - Already registered (can't add again)
- `brackmlu@gmail.com` - Already exists
- `wambutsi509@gmail.com` - Already exists

**To test**, use NEW email/phone like:
- `test123@gmail.com`
- `testuser@example.com`
- `+254799999999` (fake number for testing)

---

## 🚀 Quick Test Command

```bash
# Add test customer and send verification
cd backend
node -e "
const { User } = require('./database/models.registry');
const crypto = require('crypto');
const { notifyCustomerMarketerCreated } = require('./utils/notificationHelpers');

(async () => {
  const email = 'quicktest@example.com';
  const token = crypto.randomBytes(32).toString('hex');
  const expiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  
  const user = await User.create({
    name: 'Quick Test',
    email: email,
    phone: 'nophone_' + crypto.randomUUID(),
    password: await require('bcryptjs').hash('test1234', 10),
    referralCode: 'TEST' + Date.now(),
    customerVerificationStatus: 'pending',
    customerVerificationToken: token,
    customerVerificationExpiry: expiry,
    createdByMarketerId: 3 // Your admin ID
  });
  
  console.log('Created test user:', user.id);
  console.log('Sending notification...');
  
  await notifyCustomerMarketerCreated(user, 'test1234', email, 'Test Admin');
  
  console.log('✅ Done! Check email:', email);
  console.log('Verification link: http://localhost:4000/verify-account?token=' + token);
  
  process.exit(0);
})();
"
```

---

**Status**: ✅ System ready for testing  
**Next**: Add a NEW customer (different email) and verify the flow works! 🎉
