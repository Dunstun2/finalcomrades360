# Loyalty Points - Quick Reference Guide

## 🎯 For Developers

### Service Methods Quick Reference

```javascript
const loyaltyService = require('./backend/modules/loyalty/services/LoyaltyPointsService');

// Initialize (call once at startup)
await loyaltyService.initializeConfig();

// Get configuration value
const pointsPerShilling = await loyaltyService.getConfig('points_per_shilling');

// Calculate points for an order
const points = await loyaltyService.calculateOrderPoints(
  orderId,     // Order ID
  5000,        // Order total in KES
  userId       // User ID
);

// Award points (automatic on delivery)
const result = await loyaltyService.awardOrderPoints({
  userId: 1,
  orderId: 123,
  orderNumber: 'ORD-12345',
  orderTotal: 5000,
  transaction: t  // Optional Sequelize transaction
});

// Redeem points (at checkout)
const result = await loyaltyService.redeemPoints({
  userId: 1,
  points: 500,
  orderId: 123,
  orderTotal: 2000
});

// Refund points (on cancellation)
const result = await loyaltyService.refundOrderPoints({
  userId: 1,
  orderId: 123
});

// Admin: Award bonus
await loyaltyService.awardBonusPoints({
  userId: 1,
  points: 100,
  reason: 'Birthday bonus',
  adminId: 999
});

// Admin: Adjust points
await loyaltyService.adjustPoints({
  userId: 1,
  adjustment: -50,  // Negative to decrease
  reason: 'Manual correction',
  adminId: 999
});

// Get user summary
const summary = await loyaltyService.getUserLoyaltySummary(userId);

// Get ledger with filters
const ledger = await loyaltyService.getLedger({
  userId: 1,
  transactionType: 'order_purchase',
  limit: 50,
  offset: 0
});

// Get top users
const topUsers = await loyaltyService.getTopUsers(10);

// Get analytics
const analytics = await loyaltyService.getAnalytics();
```

### Integration Points

#### 1. Order Delivery (Award Points)
```javascript
// File: backend/modules/orders/controllers/controller.js
// In: updateOrderStatus function

if (newStatus === 'delivered' && order.userId) {
  const { awardPointsOnOrderDelivery } = require('../../loyalty/helpers/orderIntegration');
  const result = await awardPointsOnOrderDelivery(order, t);
  console.log(`✅ Awarded ${result.pointsAwarded} points`);
}
```

#### 2. Order Cancellation (Refund Points)
```javascript
// File: backend/modules/orders/controllers/controller.js
// In: cancelOrder function

if (order.userId) {
  const { refundPointsOnOrderCancellation } = require('../../loyalty/helpers/orderIntegration');
  const result = await refundPointsOnOrderCancellation(order, t);
  console.log(`✅ Refunded ${result.pointsRefunded} points`);
}
```

---

## 📊 For Admins

### Configuration Values

| Key | Current | Range | Description |
|-----|---------|-------|-------------|
| `points_per_shilling` | 0.1 | 0.01-1.0 | 1 point per X KES |
| `subscription_multiplier` | 2.0 | 1.0-5.0 | Bonus for active subscribers |
| `redemption_rate` | 100 | 10-500 | X points = 100 KES |
| `max_points_per_order` | 5000 | 100-50000 | Max points per purchase |
| `max_points_redemption_per_order` | 10000 | 100-50000 | Max discount per order |

### How to Change Configuration

1. Go to: **Admin Dashboard → Loyalty Points → Config**
2. Click on value you want to change
3. Enter new value
4. Click "Update"
5. Changes apply immediately to new transactions

### Common Adjustments

**To encourage spending:**
- Increase `points_per_shilling` (e.g., 0.1 → 0.15)
- Increase `subscription_multiplier` (e.g., 2.0 → 2.5)

**To increase redemptions:**
- Decrease `redemption_rate` (e.g., 100 → 75)
- Increase `max_points_redemption_per_order`

**To reduce liability:**
- Decrease `points_per_shilling`
- Decrease `max_points_per_order`

### Award Bonus Points

**Scenario: Birthday bonus**
1. Go to **Admin Dashboard → Loyalty Points → Users Tab**
2. Enter User ID
3. Select "Award Bonus Points"
4. Enter: Points=50, Reason="Birthday bonus"
5. Click "Award Points"

### Adjust Points

**Scenario: Correct a mistake**
1. Go to **Admin Dashboard → Loyalty Points → Users Tab**
2. Enter User ID
3. Select "Adjust Points"
4. Enter: Adjustment=-100, Reason="Duplicate redemption error"
5. Click "Adjust Points"

---

## 🧮 For Business Users

### How Points Work

**Earning:**
- Every 10 KES spent = 1 loyalty point
- Subscribers earn 2x points
- Points awarded when order is delivered
- Points never expire

**Redemption:**
- 100 points = 100 KES discount
- Apply at checkout
- Max 10,000 KES discount per order

**Rates:** (Configured in Admin Dashboard)
```
Customer: Spend 1,000 KES → Earn 100 points → Redeem for 100 KES discount
Subscriber: Spend 1,000 KES → Earn 200 points → Redeem for 200 KES discount
```

### Engagement Metrics

Track from **Admin Dashboard → Overview**:
- **Engagement Rate**: % of customers earning points
- **Points Distributed**: Total points awarded
- **Points Redeemed**: Total value of discounts given

### Leaderboard Usage

Top earners can be:
- Featured in emails/marketing
- Offered exclusive deals
- Sent special thank you gifts

---

## 🧪 Testing Checklist

### Manual Test: Award Points
```
1. Create test order: 5,000 KES
2. Mark as delivered
3. Check: User.loyaltyPoints increased by 500
4. Check ledger: Entry with transactionType='order_purchase'
✓ Pass if both verified
```

### Manual Test: Subscription Multiplier
```
1. Give user active subscription with double_points
2. Create order: 1,000 KES
3. Mark as delivered
4. Check: Points = 200 (not 100)
5. Check ledger: Notes mention multiplier
✓ Pass if 2x applied
```

### Manual Test: Redemption
```
1. User with 500 points at checkout
2. Order total: 2,000 KES
3. Enter points: 500
4. Check preview: Discount = 500 KES
5. Final total should be: 1,500 KES
✓ Pass if calculations correct
```

### Manual Test: Cancellation
```
1. Order with 300 awarded points
2. Cancel order
3. Check: User points increased by 300
4. Check ledger: Entry with transactionType='refund'
✓ Pass if points restored
```

### API Test: Get Summary
```bash
curl -H "Authorization: Bearer TOKEN" \
  https://api.yourdomain.com/api/loyalty/my-summary

Expected response:
{
  "success": true,
  "data": {
    "currentBalance": 1250,
    "potentialDiscount": 1250,
    "totalTransactions": 5,
    ...
  }
}
```

### API Test: Get Analytics
```bash
curl -H "Authorization: Bearer ADMIN_TOKEN" \
  https://api.yourdomain.com/api/admin/loyalty/analytics

Expected response:
{
  "success": true,
  "data": {
    "totalUsers": 1000,
    "usersWithPoints": 450,
    "engagementRate": "45.00",
    "totalPointsDistributed": 125000,
    ...
  }
}
```

---

## 🚨 Troubleshooting

### Problem: Points not earned on delivery

**Check 1**: Is code integrated?
```bash
grep -n "awardPointsOnOrderDelivery" backend/modules/orders/controllers/controller.js
# Should return a line, not empty
```

**Check 2**: Does order have userId?
```sql
SELECT id, userId, total, status FROM Order WHERE id = 123;
# userId should NOT be NULL
```

**Check 3**: Check ledger
```sql
SELECT * FROM LoyaltyPointsLedger WHERE orderId = 123;
# Should have entry with transactionType='order_purchase'
```

### Problem: Subscription multiplier not applied

**Check 1**: Is user subscribed?
```sql
SELECT id, userId, status FROM Subscription WHERE userId = 1 AND status = 'active';
# Should return active subscription
```

**Check 2**: Does plan have benefit?
```sql
SELECT * FROM Benefit WHERE planId = 1 AND featureCode = 'double_points';
# Should return a row
```

**Check 3**: Check ledger
```sql
SELECT * FROM LoyaltyPointsLedger WHERE userId = 1 AND transactionType = 'order_purchase';
# Check 'amount' column - should be 2x the base
```

### Problem: Configuration change not working

**Check 1**: Value saved?
```sql
SELECT value FROM LoyaltyPointsConfig WHERE key = 'points_per_shilling';
# Should show your new value
```

**Check 2**: New transactions only
- Configuration changes only affect NEW transactions
- Existing points don't recalculate
- If needed, adjust manually with admin adjust points

### Problem: API returns 404

**Check**: Routes registered?
```bash
grep -n "app.use('/api/loyalty'" backend/server.js
# Should return a line
```

---

## 📋 Common Operations

### As an Admin

**Award points to top customer:**
```
1. Admin Dashboard → Loyalty → Users Tab
2. Search User ID
3. Award Bonus: 500 points, "VIP bonus"
4. Done ✓
```

**Check top earners:**
```
1. Admin Dashboard → Loyalty → Overview Tab
2. See "Top 10 Users" table
3. Can see their email and phone
4. Can reach out to offer exclusive deals
```

**Update earning rate:**
```
1. Admin Dashboard → Loyalty → Config Tab
2. Click "points_per_shilling" value
3. Change 0.1 → 0.15 (earn more)
4. Click Update
5. Done ✓ - Applies to next orders
```

### As a Customer

**Check loyalty points:**
```
1. Customer Dashboard → My Loyalty Points
2. See current balance in big blue card
3. See "Potential Discount" amount
4. View all transaction history
```

**Preview redemption:**
```
1. At checkout
2. See "Redeem Points" section
3. Enter points amount
4. See discount preview
5. Apply if satisfied
```

---

## 📞 Support Contacts

**For Technical Issues:**
- Check LOYALTY_POINTS_SETUP.md
- Check logs: `grep -i loyalty backend.log`
- Review implementation guide

**For Business Questions:**
- Review Admin Dashboard metrics
- Check configuration options
- Contact development team for custom features

---

## 📚 Documentation Files

1. **LOYALTY_POINTS_SETUP.md** - Integration checklist
2. **LOYALTY_POINTS_QUICK_REFERENCE.md** - This file
3. **Implementation Guide** - Full documentation
4. **API Docs** - Endpoint reference

---

## 🎓 Key Concepts

**Transaction Type**: The action that caused points to change
- `order_purchase`: Points earned from buying
- `redemption`: Points spent for discount
- `bonus`: Admin-awarded bonus
- `adjustment`: Admin correction
- `refund`: Points returned from cancelled order
- `subscription_bonus`: Extra from subscription

**Ledger Entry**: Complete record of one transaction including:
- What happened (transactionType)
- How many points (amount)
- Balance before/after (previousBalance, newBalance)
- When (createdAt)
- Who did it (performedBy)

**Configuration**: System settings that affect calculations
- Changes apply to NEW transactions only
- Can be adjusted anytime without code changes
- Affects all users equally

---

## ⚡ Performance Notes

- Database indexes on userId, orderId, createdAt
- Ledger queries optimized for large datasets
- Transactions use database locks for consistency
- Pagination on all list endpoints

**Expected Performance:**
- Get user summary: <100ms
- Award points: <500ms
- Get analytics: <1s for large datasets

