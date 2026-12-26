# Loyalty Points System - Troubleshooting Guide

## 🔍 Diagnosis Steps

### Step 1: Verify Installation

```bash
# Check backend files exist
ls -la backend/modules/loyalty/models/
ls -la backend/modules/loyalty/services/
ls -la backend/modules/loyalty/controllers/
ls -la backend/modules/loyalty/routes/

# Check frontend files exist
ls -la frontend/src/modules/users/pages/MyLoyaltyPoints.jsx
ls -la frontend/src/modules/admin/pages/LoyaltyPointsAdmin.jsx

# Check migration exists
ls -la backend/migrations/ | grep loyalty
```

### Step 2: Verify Database

```bash
# Connect to database
mysql -h localhost -u user -p database_name

# Check tables exist
SHOW TABLES LIKE 'LoyaltyPoints%';

# Should show:
# - LoyaltyPointsLedger
# - LoyaltyPointsConfig

# Check schema
DESCRIBE LoyaltyPointsLedger;
DESCRIBE LoyaltyPointsConfig;

# Check configuration initialized
SELECT * FROM LoyaltyPointsConfig;

# Should show 5 rows with default values
```

### Step 3: Verify Routes Registered

```bash
# Check server.js
grep -n "loyalty" backend/server.js

# Should find:
# const loyaltyRoutes = require('./modules/loyalty/routes/index');
# app.use('/api/loyalty', loyaltyRoutes);

# If not found, routes are not registered
```

### Step 4: Test API

```bash
# Get user summary (requires auth token)
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:5001/api/loyalty/my-summary

# If 404: Routes not registered
# If 401: Auth required or token invalid
# If 500: Check error logs

# Get admin analytics
curl -H "Authorization: Bearer ADMIN_TOKEN" \
  http://localhost:5001/api/admin/loyalty/analytics

# If 403: Requires admin role
# If 404: Routes not registered
```

---

## ❌ Common Issues & Solutions

### Issue 1: "Cannot GET /api/loyalty/..."

**Symptoms:**
- API returns 404
- Routes not found

**Causes:**
- Routes not registered in server.js
- Route path typo

**Solution:**
```javascript
// In backend/server.js
const loyaltyRoutes = require('./modules/loyalty/routes/index');
app.use('/api/loyalty', loyaltyRoutes);  // ← Must come BEFORE app.listen()

// Verify:
grep -n "app.use('/api/loyalty'" backend/server.js
```

---

### Issue 2: "LoyaltyPointsLedger is not defined"

**Symptoms:**
- Error: "Cannot read property 'findOne' of undefined"
- LoyaltyPointsLedger mentioned in error

**Causes:**
- Model not registered in models.registry.js
- Model not exported

**Solution:**
```javascript
// In backend/database/models.registry.js
// Should have both:
const LoyaltyPointsLedger = require('../modules/loyalty/models/LoyaltyPointsLedger')(sequelize, Sequelize.DataTypes);
const LoyaltyPointsConfig = require('../modules/loyalty/models/LoyaltyPointsConfig')(sequelize, Sequelize.DataTypes);

// And both in exports:
module.exports = {
  // ... other models ...
  LoyaltyPointsLedger,
  LoyaltyPointsConfig,
  // ... rest ...
};
```

**Verify:**
```bash
grep -n "LoyaltyPointsLedger\|LoyaltyPointsConfig" backend/database/models.registry.js
```

---

### Issue 3: "Table 'LoyaltyPointsLedger' doesn't exist"

**Symptoms:**
- Database error when awarding points
- "ER_NO_SUCH_TABLE" error

**Causes:**
- Migration not run
- Database not synced

**Solution:**
```bash
# Run migration
npm run migrate
# or
npx sequelize-cli db:migrate --env production

# Verify migration ran
mysql -h localhost -u user -p database_name \
  -e "SHOW TABLES LIKE 'LoyaltyPoints%';"

# Should show both tables
```

---

### Issue 4: Points Not Earned on Order Delivery

**Symptoms:**
- Order marked as delivered
- User.loyaltyPoints unchanged
- No ledger entry created

**Causes:**
1. Integration code not added
2. Order missing userId
3. Service error (check logs)

**Diagnosis:**

```bash
# Check 1: Integration code exists?
grep -n "awardPointsOnOrderDelivery" \
  backend/modules/orders/controllers/controller.js

# If nothing found: code not integrated
```

```sql
-- Check 2: Does order have userId?
SELECT id, userId, total, status FROM Order WHERE id = 123;

-- If userId is NULL: order is for guest/not logged in
```

```bash
# Check 3: Check error logs
tail -100 logs/error.log | grep -i "loyalty\|points"

# Look for:
# - "Cannot read property" errors
# - "Cannot connect to database"
# - Service initialization errors
```

**Solution:**

If integration code not present, add to `backend/modules/orders/controllers/controller.js`:

```javascript
// In updateOrderStatus function, after updating status to 'delivered'
if (newStatus === 'delivered' && order.userId) {
  try {
    const { awardPointsOnOrderDelivery } = require('../../loyalty/helpers/orderIntegration');
    const pointsResult = await awardPointsOnOrderDelivery(order, t);
    
    if (pointsResult.success) {
      console.log(`✅ Awarded ${pointsResult.pointsAwarded} points to User #${order.userId}`);
    } else {
      console.warn(`⚠️ Points not awarded: ${pointsResult.reason}`);
    }
  } catch (err) {
    console.error('Error awarding loyalty points:', err);
    // Don't fail order, just log error
  }
}
```

---

### Issue 5: Subscription Multiplier Not Applied

**Symptoms:**
- Subscriber gets same points as non-subscriber
- Expected: 2x points, Actual: 1x points

**Causes:**
1. Subscription not active
2. Plan doesn't have 'double_points' benefit
3. Service not checking subscription

**Diagnosis:**

```sql
-- Check 1: Is user subscribed?
SELECT id, userId, status, planId FROM Subscription 
WHERE userId = 1 AND status = 'active';

-- If no results: User not subscribed
```

```sql
-- Check 2: Does plan have benefit?
SELECT * FROM Benefit 
WHERE planId = 1 AND featureCode = 'double_points';

-- If no results: Benefit not configured on plan
```

**Solution:**

1. Subscribe user to a plan with 'double_points' benefit:
```sql
-- Make sure plan has the benefit
INSERT INTO Benefit (planId, featureCode, description)
VALUES (1, 'double_points', '2x loyalty points');

-- Or update subscription to active
UPDATE Subscription SET status = 'active' WHERE userId = 1;
```

2. Test again - new orders should get 2x points

---

### Issue 6: "Insufficient Points" at Redemption

**Symptoms:**
- Tried to redeem 500 points
- Error: "Insufficient points"
- But user showed more points

**Causes:**
1. Points already redeemed
2. Data race condition
3. Balance calculation error

**Solution:**

```sql
-- Check actual balance
SELECT loyaltyPoints FROM User WHERE id = 1;

-- Check all recent transactions
SELECT * FROM LoyaltyPointsLedger 
WHERE userId = 1 
ORDER BY createdAt DESC 
LIMIT 20;

-- Sum them up to verify
SELECT SUM(amount) as totalDelta FROM LoyaltyPointsLedger WHERE userId = 1;

-- Should match User.loyaltyPoints
```

If balance is wrong, manually correct:
```javascript
// In admin dashboard:
1. Go to Loyalty → Users Tab
2. Search User ID
3. Use "Adjust Points" form
4. Adjustment = (correctBalance - currentBalance)
5. Reason = "Balance correction"
```

---

### Issue 7: Configuration Changes Not Working

**Symptoms:**
- Changed points_per_shilling to 0.2
- New orders still award 0.1x points
- Old rate still applies

**Causes:**
- Configuration change not saved
- Server not reading updated config
- Cache not invalidated

**Solution:**

```bash
# Verify config updated in DB
mysql -h localhost -u user -p database -e \
  "SELECT value FROM LoyaltyPointsConfig WHERE key = 'points_per_shilling';"

# Should show new value

# If old value: Update not saved
# → Go to Admin Dashboard → Config Tab → Update value
# → Click Update button
# → Reload page to verify
```

**Important**: Configuration changes only affect NEW transactions
- Existing points won't recalculate
- If needed, use admin "Adjust Points" to fix

---

### Issue 8: 403 Forbidden on Admin Endpoints

**Symptoms:**
- API returns 403
- "Insufficient permissions" or "Admin only"

**Causes:**
- User not admin
- Token doesn't have admin role
- Auth middleware rejecting request

**Solution:**

```bash
# Check user role
mysql -h localhost -u user -p database \
  -e "SELECT id, email, role FROM User WHERE id = 123;"

# Should show 'admin' or 'super_admin' role

# If not admin:
# 1. Use actual admin account
# 2. OR: Promote user to admin
UPDATE User SET role = 'admin' WHERE id = 123;

# Restart server or invalidate token cache
```

---

### Issue 9: Dashboard Not Loading (Blank Page)

**Symptoms:**
- Customer or admin dashboard shows blank
- No error messages
- Network tab shows 200 OK on API calls

**Causes:**
1. API returning empty data
2. Frontend error (check console)
3. Auth issues

**Solution:**

```bash
# Step 1: Check browser console
# Open: DevTools → Console
# Look for JavaScript errors

# Common error: "Cannot read property 'currentBalance' of null"
# → API returned null, component expects data

# Step 2: Check API response
# Open: DevTools → Network tab
# Find: GET /api/loyalty/my-summary
# Check Response tab

# Should have:
{
  "success": true,
  "data": {
    "currentBalance": 1250,
    ...
  }
}

# If empty {} or null: Check service error logs
```

```bash
# Step 3: Check server logs
tail -50 backend.log | grep -i "loyalty\|error"

# Look for service initialization errors
```

---

### Issue 10: "Invalid Points Amount" Error

**Symptoms:**
- Try to award/adjust points
- Error: "Invalid points amount"

**Causes:**
- Entered non-integer
- Points = 0
- Negative without proper field
- NaN value

**Solution:**

**For Award Bonus:**
- Points must be positive integer (100, 500, etc.)
- Cannot be 0 or decimal
- Must be valid number

**For Adjust Points:**
- Adjustment can be positive or negative (-100, +50)
- Must be integer
- Cannot be 0

**Example:**
```
❌ Invalid: Points = "abc"
❌ Invalid: Points = 0
❌ Invalid: Points = 100.5
✅ Valid: Points = 100
✅ Valid: Points = 1000

❌ Invalid: Adjustment = 0
❌ Invalid: Adjustment = "fifty"
✅ Valid: Adjustment = -50
✅ Valid: Adjustment = 100
```

---

## 🔧 Manual Fixes

### Fix 1: Resync Config from Scratch

If configuration is corrupted:

```bash
# Delete all config entries
mysql -h localhost -u user -p database \
  -e "DELETE FROM LoyaltyPointsConfig;"

# Initialize again
# Restart server or run:
node -e "
  const service = require('./backend/modules/loyalty/services/LoyaltyPointsService');
  service.initializeConfig().then(() => console.log('Done'));
"
```

### Fix 2: Fix User Points Balance

If balance is incorrect:

```sql
-- Get correct balance from ledger
SELECT SUM(amount) as correctBalance 
FROM LoyaltyPointsLedger 
WHERE userId = 1;

-- Update user
UPDATE User SET loyaltyPoints = [correctBalance] WHERE id = 1;

-- Record correction as ledger entry
INSERT INTO LoyaltyPointsLedger 
(userId, transactionType, amount, description, previousBalance, newBalance, performedBy, status)
VALUES (1, 'adjustment', [delta], 'Balance correction', [oldBalance], [newBalance], 'Manual Fix', 'completed');
```

### Fix 3: Clear Invalid Ledger Entries

If ledger has corrupt entries:

```sql
-- Find problematic entries
SELECT * FROM LoyaltyPointsLedger 
WHERE amount = 0 OR amount IS NULL 
OR previousBalance IS NULL 
OR newBalance IS NULL;

-- Delete (backup first!)
DELETE FROM LoyaltyPointsLedger 
WHERE amount = 0 OR previousBalance IS NULL;
```

---

## 📊 Performance Troubleshooting

### Slow Analytics Queries

**Symptom**: Analytics page takes >5 seconds to load

**Solution:**

```sql
-- Check indexes
SHOW INDEX FROM LoyaltyPointsLedger;

-- Should have indexes on:
-- - userId
-- - orderId
-- - createdAt
-- - transactionType

-- If missing, add them:
ALTER TABLE LoyaltyPointsLedger ADD INDEX idx_userId (userId);
ALTER TABLE LoyaltyPointsLedger ADD INDEX idx_createdAt (createdAt);
ALTER TABLE LoyaltyPointsLedger ADD INDEX idx_transactionType (transactionType);

-- For large tables, consider archiving old data
-- Or adding partitioning by date
```

### High Database Connections

**Symptom**: "Too many connections" error

**Solution:**

1. Check if queries are properly closed
2. Verify connection pooling configured
3. Add middleware timeout

```javascript
// In controller, ensure queries are awaited:
const result = await LoyaltyPointsLedger.findAll(...);  // ← await is important
```

---

## 🆘 Getting Help

### Information to Collect

If requesting support, provide:

1. **Error message**: Full error text
2. **Logs**: Last 50 lines of error log
3. **Database state**: 
   ```sql
   SELECT * FROM User WHERE id = [userId] \G
   SELECT * FROM LoyaltyPointsLedger WHERE userId = [userId] LIMIT 5 \G
   SELECT * FROM LoyaltyPointsConfig \G
   ```
4. **Steps to reproduce**
5. **Expected vs actual behavior**

### Debug Mode

Enable detailed logging:

```javascript
// In LoyaltyPointsService.js, add:
console.log('[LOYALTY_DEBUG]', {
  userId,
  orderTotal,
  calculatedPoints,
  subscriptionActive,
  appliedMultiplier,
  finalPoints
});
```

---

## ✅ Verification Checklist

After troubleshooting:

- [ ] Database tables exist
- [ ] Routes registered
- [ ] Models in registry
- [ ] Config initialized
- [ ] Integration code present
- [ ] No JavaScript errors in console
- [ ] API endpoints respond with 200
- [ ] Points earned on delivery
- [ ] Points refunded on cancellation
- [ ] Subscription multiplier applied
- [ ] Redemption calculation correct
- [ ] Admin actions work
- [ ] Configuration changes apply

If all checked: System is working correctly ✓

