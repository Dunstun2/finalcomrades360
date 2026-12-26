# Loyalty Points System - Architecture Overview

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND LAYER                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌────────────────────────────┐    ┌────────────────────────┐  │
│  │  Customer Dashboard        │    │  Admin Dashboard       │  │
│  ├────────────────────────────┤    ├────────────────────────┤  │
│  │ • Points Balance           │    │ • Analytics            │  │
│  │ • Transactions             │    │ • Top Users            │  │
│  │ • Redemption Preview       │    │ • Award Bonus          │  │
│  │ • How It Works             │    │ • Adjust Points        │  │
│  │ • Redeem Button            │    │ • Config Editor        │  │
│  │                            │    │ • Ledger Viewer        │  │
│  │  MyLoyaltyPoints.jsx       │    │  LoyaltyPointsAdmin    │  │
│  │  (380 lines)               │    │  .jsx (520 lines)      │  │
│  └────────────────────────────┘    └────────────────────────┘  │
│           │                                     │                │
│           │ API Calls (10 endpoints)            │                │
│           └─────────────────────────────────────┘                │
│                        ↓                                         │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    API LAYER (Express)                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │            LoyaltyController (340 lines)                │   │
│  ├─────────────────────────────────────────────────────────┤   │
│  │  Customer Routes:                                       │   │
│  │  • GET /api/loyalty/my-summary                          │   │
│  │  • GET /api/loyalty/my-transactions                     │   │
│  │  • GET /api/loyalty/redemption-preview                  │   │
│  │                                                         │   │
│  │  Admin Routes:                                          │   │
│  │  • GET  /api/admin/loyalty/ledger                       │   │
│  │  • GET  /api/admin/loyalty/users/:id                    │   │
│  │  • GET  /api/admin/loyalty/top-users                    │   │
│  │  • GET  /api/admin/loyalty/analytics                    │   │
│  │  • POST /api/admin/loyalty/award-bonus                  │   │
│  │  • POST /api/admin/loyalty/adjust-points                │   │
│  │  • GET  /api/admin/loyalty/config                       │   │
│  │  • PATCH /api/admin/loyalty/config/:key                 │   │
│  └─────────────────────────────────────────────────────────┘   │
│           │                                                     │
│           │ Routes                                              │
│           ↓                                                     │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    SERVICE LAYER                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌────────────────────────────────────────────────────────┐    │
│  │      LoyaltyPointsService (540 lines, 11 methods)      │    │
│  ├────────────────────────────────────────────────────────┤    │
│  │                                                        │    │
│  │  Earning Logic:                                        │    │
│  │  • calculateOrderPoints(orderId, total, userId)        │    │
│  │  • awardOrderPoints(...)                               │    │
│  │                                                        │    │
│  │  Redemption Logic:                                     │    │
│  │  • redeemPoints(userId, points, orderId, total)        │    │
│  │  • getRedemptionPreview(...)                           │    │
│  │                                                        │    │
│  │  Refund Logic:                                         │    │
│  │  • refundOrderPoints(userId, orderId)                  │    │
│  │                                                        │    │
│  │  Admin Operations:                                     │    │
│  │  • awardBonusPoints(userId, points, reason, adminId)   │    │
│  │  • adjustPoints(userId, adjustment, reason, adminId)   │    │
│  │                                                        │    │
│  │  Query & Analytics:                                    │    │
│  │  • getUserLoyaltySummary(userId)                       │    │
│  │  • getLedger(filters)                                  │    │
│  │  • getTopUsers(limit)                                  │    │
│  │  • getAnalytics()                                      │    │
│  │                                                        │    │
│  │  Configuration:                                        │    │
│  │  • initializeConfig()                                  │    │
│  │  • getConfig(key)                                      │    │
│  │                                                        │    │
│  └────────────────────────────────────────────────────────┘    │
│                      ↓                                          │
│  ┌────────────────────────────────────────────────────────┐    │
│  │      Order Integration Helpers (60 lines)              │    │
│  ├────────────────────────────────────────────────────────┤    │
│  │  • awardPointsOnOrderDelivery()                        │    │
│  │  • refundPointsOnOrderCancellation()                   │    │
│  └────────────────────────────────────────────────────────┘    │
│                                                                   │
│           ↓ (Transactions, Queries)                             │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    DATA LAYER (Sequelize ORM)                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌────────────────────────────┐  ┌──────────────────────────┐  │
│  │ LoyaltyPointsLedger        │  │ LoyaltyPointsConfig      │  │
│  ├────────────────────────────┤  ├──────────────────────────┤  │
│  │ id (PK)                    │  │ id (PK)                  │  │
│  │ userId (FK)                │  │ key (VARCHAR, UNIQUE)    │  │
│  │ transactionType (ENUM)     │  │ value (DECIMAL)          │  │
│  │ amount (INT)               │  │ description (TEXT)       │  │
│  │ orderId (FK, nullable)     │  │ category (ENUM)          │  │
│  │ orderNumber (VARCHAR)      │  │ isActive (BOOLEAN)       │  │
│  │ reference (VARCHAR)        │  │ createdAt/updatedAt      │  │
│  │ description (TEXT)         │  │                          │  │
│  │ pointsEarningRule (VARCHAR)│  │ Default Values:          │  │
│  │ previousBalance (INT)      │  │ • points_per_shilling    │  │
│  │ newBalance (INT)           │  │ • subscription_multiplier│  │
│  │ performedBy (VARCHAR)      │  │ • redemption_rate        │  │
│  │ status (ENUM)              │  │ • max_points_per_order   │  │
│  │ metadata (JSON)            │  │ • max_points_redemption  │  │
│  │ createdAt/updatedAt        │  │                          │  │
│  │                            │  │                          │  │
│  │ Indexes:                   │  │ No indexes needed        │  │
│  │ • userId                   │  │ (small, frequently read) │  │
│  │ • orderId                  │  │                          │  │
│  │ • createdAt                │  │                          │  │
│  │ • transactionType          │  │                          │  │
│  └────────────────────────────┘  └──────────────────────────┘  │
│                                                                   │
│           ↓ (SQL Queries via Sequelize)                         │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                   DATABASE LAYER (MySQL)                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  LoyaltyPointsLedger       LoyaltyPointsConfig                  │
│  ├─ id                     ├─ id                                │
│  ├─ userId                 ├─ key (points_per_shilling, etc)    │
│  ├─ transactionType        ├─ value (0.1, 2.0, 100, etc)        │
│  ├─ amount                 ├─ description                       │
│  ├─ orderId                ├─ category                          │
│  ├─ previousBalance        ├─ isActive                          │
│  ├─ newBalance             ├─ timestamps                        │
│  ├─ performedBy                                                 │
│  ├─ status                                                      │
│  ├─ timestamps                                                  │
│  └─ Millions of rows       └─ 5-10 rows                         │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                 INTEGRATION POINTS                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────────────────────┐                                │
│  │ Order Controller            │                                │
│  ├─────────────────────────────┤                                │
│  │ updateOrderStatus()         │                                │
│  │  ↓                          │                                │
│  │  if status === 'delivered'  │                                │
│  │    → awardPointsOnOrderDelivery()                            │
│  │                             │                                │
│  │ cancelOrder()               │                                │
│  │  ↓                          │                                │
│  │  if userId exists           │                                │
│  │    → refundPointsOnOrderCancellation()                       │
│  └─────────────────────────────┘                                │
│           ↓                                                     │
│  Hooks into existing order workflow                            │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

## 🔄 Data Flow Diagrams

### Flow 1: Customer Earns Points

```
Customer Makes Purchase
        ↓
Order Created (order_placed)
        ↓
Order Confirmed & Sent
        ↓
Order Delivered (delivered)
        ↓
Backend Event: updateOrderStatus('delivered')
        ↓
awardPointsOnOrderDelivery() Called
        ↓
LoyaltyPointsService.awardOrderPoints()
        ↓
1. Fetch user's current balance (lock for update)
2. Calculate points = total × 0.1
3. Check subscription (apply 2x multiplier if active)
4. Apply cap (max 5000)
5. Create ledger entry with 'order_purchase' type
6. Update User.loyaltyPoints += earned
        ↓
Ledger Entry Created
        ↓
User.loyaltyPoints Updated
        ↓
Customer Sees Points in Dashboard
```

### Flow 2: Customer Redeems Points

```
Customer at Checkout
        ↓
Has Points Option Section
        ↓
Enters Points Amount
        ↓
Frontend: GET /api/loyalty/redemption-preview?points=X
        ↓
Backend Calculates:
1. Fetch user's balance (verify enough points)
2. Calculate discount = points ÷ redemption_rate × 100
3. Check against max_points_redemption_per_order cap
4. Return discount amount
        ↓
Preview Shown to Customer
        ↓
Customer Approves
        ↓
Order Created with pointsRedeemed = X
        ↓
LoyaltyPointsService.redeemPoints()
        ↓
1. Verify sufficient balance (lock for update)
2. Create ledger entry with 'redemption' type
3. Update User.loyaltyPoints -= redeemed
4. Apply discount to order total
        ↓
Order Total Reduced by Discount
        ↓
Payment Processed for Reduced Amount
```

### Flow 3: Order Cancelled → Points Refunded

```
Customer Cancels Order
        ↓
Backend Event: cancelOrder(orderId)
        ↓
refundPointsOnOrderCancellation() Called
        ↓
LoyaltyPointsService.refundOrderPoints()
        ↓
1. Find original 'order_purchase' ledger entry
2. Retrieve amount from that transaction
3. Create ledger entry with 'refund' type
4. Update User.loyaltyPoints += refunded
        ↓
Ledger Entry Created
        ↓
User.loyaltyPoints Restored
        ↓
Customer Sees Updated Balance
```

### Flow 4: Admin Awards Bonus

```
Admin Dashboard
        ↓
Navigates to: Loyalty → Users Tab
        ↓
Searches User ID
        ↓
Fills "Award Bonus Points" Form
├─ User ID: 123
├─ Points: 100
└─ Reason: "Birthday bonus"
        ↓
Clicks "Award Points"
        ↓
POST /api/admin/loyalty/award-bonus
        ↓
Backend:
LoyaltyPointsService.awardBonusPoints()
        ↓
1. Fetch user (lock for update)
2. Create ledger entry with 'bonus' type
3. Update User.loyaltyPoints += points
4. Record admin ID who performed action
        ↓
Ledger Entry Created
        ↓
User.loyaltyPoints Updated
        ↓
Admin Dashboard Updated
```

## 🔗 Integration Hooks

### Hook 1: Order Delivery
**Location**: `backend/modules/orders/controllers/controller.js` → `updateOrderStatus()`

```javascript
// After order status changes to 'delivered'
if (newStatus === 'delivered' && order.userId) {
  const { awardPointsOnOrderDelivery } = require('../../loyalty/helpers/orderIntegration');
  const result = await awardPointsOnOrderDelivery(order, t);
  
  if (result.success) {
    console.log(`✅ Awarded ${result.pointsAwarded} points`);
  }
}
```

### Hook 2: Order Cancellation
**Location**: `backend/modules/orders/controllers/controller.js` → `cancelOrder()`

```javascript
// Before completing cancellation
if (order.userId) {
  const { refundPointsOnOrderCancellation } = require('../../loyalty/helpers/orderIntegration');
  const result = await refundPointsOnOrderCancellation(order, t);
  
  if (result.success) {
    console.log(`✅ Refunded ${result.pointsRefunded} points`);
  }
}
```

## 📊 Database Relationships

```
User (1) ──────── (∞) LoyaltyPointsLedger
  id                    userId (FK)
  loyaltyPoints         ↓
                   Each ledger entry
                   tracks a transaction
                        
Order (1) ──────── (∞) LoyaltyPointsLedger
  id                    orderId (FK, nullable)
  total                 ↓
                   Links transaction
                   to order if relevant
                        
                  LoyaltyPointsConfig
                   (Global Settings)
                   - points_per_shilling
                   - subscription_multiplier
                   - redemption_rate
                   - max_points_per_order
                   - max_points_redemption
```

## 🔒 Transaction Safety

```
Scenario: Award Points

1. BEGIN TRANSACTION
   ├─ LOCK User row (FOR UPDATE)
   ├─ Read current balance
   ├─ Calculate new balance
   ├─ UPDATE User SET loyaltyPoints = newBalance
   ├─ INSERT INTO LoyaltyPointsLedger (...)
   └─ COMMIT

Result: Atomic operation - either both succeed or both fail
```

## 📈 System Scaling

```
Current Configuration:
├─ Small Dataset (< 1M transactions)
│  └─ Single server adequate
│
├─ Medium Dataset (1M - 10M transactions)
│  └─ Consider database replication
│  └─ Add read replicas for analytics
│
└─ Large Dataset (> 10M transactions)
   ├─ Partition ledger by date
   ├─ Archive old data
   ├─ Add caching layer (Redis)
   └─ Optimize analytics queries

Performance Characteristics:
├─ Get user summary: O(1) - indexed on userId
├─ Get ledger: O(n) - limited by pagination
├─ Award points: O(1) - single row update
└─ Get analytics: O(n) - full table scan (acceptable)
```

## 🎯 Configuration Values & Impact

```
points_per_shilling (0.1)
  ↓
  Earning Rate Control
  ├─ Increase → Higher liability but more engagement
  └─ Decrease → Lower loyalty but save costs

subscription_multiplier (2.0)
  ↓
  Subscription Incentive
  ├─ Increase → Drive subscriptions
  └─ Decrease → Reduce acquired value

redemption_rate (100)
  ↓
  Redemption Economics
  ├─ Increase → Reduce discount value, save costs
  └─ Decrease → Increase discount value, boost usage

max_points_per_order (5000)
  ↓
  Cap per Purchase
  ├─ Increase → Allow bulk buyers to earn more
  └─ Decrease → Reduce per-transaction liability

max_points_redemption_per_order (10000)
  ↓
  Max Discount Cap
  ├─ Increase → Allow larger discounts
  └─ Decrease → Reduce per-order impact
```

## ✨ Unique Features

```
Audit Trail
├─ Every transaction logged
├─ Performer tracked (system/admin ID)
├─ Previous & new balance recorded
└─ Reason documented

Subscription Integration
├─ Checks active subscription at earning time
├─ Applies multiplier if 'double_points' benefit present
├─ Records multiplier in metadata
└─ Updates config to adjust

Error Recovery
├─ Manual adjustment capability
├─ No point loss (can refund)
├─ Admin can correct mistakes
└─ Full history preserved
```

