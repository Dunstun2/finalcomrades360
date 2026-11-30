# 🔄 Restart Backend Server - REQUIRED

## ⚠️ IMPORTANT: Server Restart Needed

The `.env` file has been updated to fix the localhost URL issue. You **MUST restart the backend server** for changes to take effect.

---

## 🚀 How to Restart

### Option 1: Using PM2 (Recommended for Production)
```bash
pm2 restart backend
# or
pm2 restart all
```

### Option 2: Using npm/nodemon
If running with `npm run dev`:
1. Stop the server: `Ctrl + C`
2. Start again: `npm run dev`

### Option 3: Using PowerShell (if running as process)
1. Find the process: `Get-Process -Name node`
2. Stop it: `Stop-Process -Name node -Force`
3. Start again: `cd backend; npm run dev`

---

## ✅ Verification After Restart

### 1. Check Environment Variable
```bash
cd backend
node -e "require('dotenv').config({ path: '../.env' }); console.log('FRONTEND_URL:', process.env.FRONTEND_URL);"
```

**Expected Output**: `FRONTEND_URL: https://comrades360.shop`

### 2. Test Email Notification
1. Go to Marketing Dashboard → Add Customer
2. Add test customer with email
3. Check email received
4. **Verify links use**: `https://comrades360.shop` (NOT `localhost:4000`)

---

## 📧 Fix for Existing Customers

The 2 customers you already added have verification links with localhost URLs. They won't work. Here's how to fix:

### Quick Fix: Generate New Verification Links

```bash
cd backend
node scripts/regenerate-verification-tokens.js
```

Or manually run:
```bash
cd backend
node -e "
const { User } = require('./database/models.registry');
const crypto = require('crypto');
const { notifyCustomerMarketerCreated } = require('./utils/notificationHelpers');

(async () => {
  const users = await User.findAll({ 
    where: { customerVerificationStatus: 'pending' } 
  });
  
  console.log('Found', users.length, 'users needing new verification tokens\n');
  
  for (const user of users) {
    const newToken = crypto.randomBytes(32).toString('hex');
    await user.update({ customerVerificationToken: newToken });
    
    // Get marketer
    const marketer = await User.findByPk(user.createdByMarketerId);
    const marketerName = marketer?.name || 'Comrades360 Team';
    
    // Resend notification
    const email = !user.email.includes('@placeholder.local') ? user.email : null;
    const phone = !user.phone.startsWith('nophone_') ? user.phone : null;
    const identifier = email || phone;
    
    if (identifier) {
      await notifyCustomerMarketerCreated(user, '[Use existing password]', identifier, marketerName);
      console.log('✅ Sent new verification to:', identifier);
    }
  }
  
  console.log('\n✅ All verification tokens regenerated and emails sent!');
  process.exit(0);
})();
"
```

---

## 🎯 What Was Fixed

### Changed in `.env`:
```diff
- NODE_ENV=development
- FRONTEND_URL=http://localhost:4000

+ NODE_ENV=production
+ FRONTEND_URL=https://comrades360.shop
```

### Impact:
✅ All verification emails will now have working links
✅ All login links will work
✅ All dashboard links will work
✅ All referral links will work

---

## 🧪 Final Test

After restarting:

1. **Add new customer**
2. **Check email content**  
3. **Should see**:
   ```
   Click here to verify:
   https://comrades360.shop/verify-account?token=...
   
   Login here: https://comrades360.shop/login
   ```
4. **Click link** - Should work! ✅

---

**Status**: ⚠️ Waiting for server restart  
**Next**: Restart backend → Test → Done! ✅
