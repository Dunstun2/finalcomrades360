# Seller Management System - Architecture Diagram

## 🏗️ System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        ADMIN FRONTEND                            │
│                   (React/Vue/Angular - To Be Built)              │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Seller List  │  Seller Details  │  Analytics Dashboard  │  │
│  │  Suspension   │  Verification    │  Payout Management    │  │
│  └──────────────────────────────────────────────────────────┘  │
└───────────────────────────────┬─────────────────────────────────┘
                                │ HTTP/REST API + JWT Auth
                                │
┌───────────────────────────────▼─────────────────────────────────┐
│                       BACKEND API LAYER                          │
│                                                                  │
│  ┌────────────────────────────────────────────────────────┐    │
│  │            Admin Authentication Middleware              │    │
│  │          (auth + adminOnly middleware check)            │    │
│  └────────────────────────────────────────────────────────┘    │
│                             │                                    │
│  ┌────────────────────────────────────────────────────────┐    │
│  │         Seller Management Routes                        │    │
│  │     /api/admin/sellers/*                                │    │
│  │                                                          │    │
│  │  • GET    /sellers                                      │    │
│  │  • GET    /sellers/analytics                            │    │
│  │  • GET    /sellers/:id                                  │    │
│  │  • GET    /sellers/:id/products                         │    │
│  │  • GET    /sellers/:id/orders                           │    │
│  │  • GET    /sellers/:id/transactions                     │    │
│  │  • PATCH  /sellers/:id/suspend                          │    │
│  │  • PATCH  /sellers/:id/verify                           │    │
│  └────────────────────────────────────────────────────────┘    │
│                             │                                    │
│  ┌────────────────────────────────────────────────────────┐    │
│  │      Seller Management Controller                       │    │
│  │   (sellerManagement.controller.js)                      │    │
│  │                                                          │    │
│  │  • getAllSellers()                                      │    │
│  │  • getSellerDetails()                                   │    │
│  │  • getSellerProducts()                                  │    │
│  │  • getSellerOrders()                                    │    │
│  │  • getSellerTransactions()                              │    │
│  │  • suspendSeller()                                      │    │
│  │  • verifySeller()                                       │    │
│  │  • getSellerAnalytics()                                 │    │
│  └────────────────────────────────────────────────────────┘    │
│                             │                                    │
└─────────────────────────────┼────────────────────────────────────┘
                              │
                              │ Sequelize ORM
                              │
┌─────────────────────────────▼─────────────────────────────────┐
│                      DATABASE LAYER                            │
│                                                                │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │    User      │  │SellerProfile │  │  SellerPayout    │   │
│  │   (Existing) │  │    (New)     │  │     (New)        │   │
│  ├──────────────┤  ├──────────────┤  ├──────────────────┤   │
│  │ id           │◄─┤ userId (FK)  │  │ id               │   │
│  │ name         │  │ businessReg  │  │ userId (FK)      │◄┐ │
│  │ email        │  │ taxId        │  │ amount           │ │ │
│  │ phone        │  │ kycStatus    │  │ method           │ │ │
│  │ role         │  │ totalSales   │  │ status           │ │ │
│  │ roles []     │  │ totalOrders  │  │ processedBy (FK) │─┘ │
│  │ wallet       │  │ avgRating    │  │ transactionRef   │   │
│  │ ...          │  │ responseRate │  │ ...              │   │
│  └──────────────┘  │ healthScore  │  └──────────────────┘   │
│         │          │ sellerTier   │                          │
│         │          │ warnings     │  ┌──────────────────────┐│
│         │          │ strikes      │  │SellerPerformanceLog ││
│         │          │ ...          │  │       (New)         ││
│         │          └──────────────┘  ├──────────────────────┤│
│         │                            │ id                   ││
│         │          ┌──────────────┐  │ userId (FK)          ││
│         └──────────┤   Product    │  │ periodStart          ││
│                    │  (Existing)  │  │ periodEnd            ││
│                    ├──────────────┤  │ salesAmount          ││
│                    │ id           │  │ ordersCount          ││
│                    │ sellerId (FK)│◄─┤ earningsAmount       ││
│                    │ name         │  │ avgRating            ││
│                    │ price        │  │ conversionRate       ││
│                    │ status       │  │ snapshot (JSON)      ││
│                    │ ...          │  │ ...                  ││
│                    └──────────────┘  └──────────────────────┘│
│                            │                                   │
│         ┌──────────────────┼────────────────┐                 │
│         │                  │                │                 │
│  ┌──────▼─────┐   ┌────────▼──────┐  ┌─────▼──────┐         │
│  │   Order    │   │  Transaction  │  │   Wallet   │         │
│  │ (Existing) │   │   (Existing)  │  │ (Existing) │         │
│  ├────────────┤   ├───────────────┤  ├────────────┤         │
│  │ id         │   │ id            │  │ id         │         │
│  │ sellerId   │   │ userId        │  │ userId     │         │
│  │ buyerId    │   │ orderId       │  │ balance    │         │
│  │ status     │   │ amount        │  │ pending    │         │
│  │ total      │   │ type          │  │ ...        │         │
│  │ ...        │   │ status        │  └────────────┘         │
│  └────────────┘   │ ...           │                          │
│                   └───────────────┘                          │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

---

## 🔄 Data Flow Diagram

### 1️⃣ List All Sellers

```
Admin UI
   │
   └─► GET /api/admin/sellers?status=active
           │
           ├─► Auth Middleware (Verify JWT + Admin Role)
           │
           ├─► sellerManagement.controller.getAllSellers()
           │      │
           │      ├─► User.findAndCountAll({ where: {...}, include: [Wallet] })
           │      │
           │      ├─► For each seller:
           │      │      ├─► Order.findOne({ aggregate: SUM(total), COUNT(*) })
           │      │      ├─► Product.count({ where: { sellerId } })
           │      │      └─► Transaction.sum({ where: { userId, status: 'pending' } })
           │      │
           │      └─► Return enriched sellers + pagination
           │
           └─► Response: { sellers: [...], pagination: {...} }
```

---

### 2️⃣ Get Seller Details

```
Admin UI
   │
   └─► GET /api/admin/sellers/123
           │
           ├─► Auth Middleware
           │
           ├─► sellerManagement.controller.getSellerDetails()
           │      │
           │      ├─► User.findByPk(123, { include: [Wallet] })
           │      │
           │      ├─► Calculate Metrics:
           │      │      ├─► Order.findAll({ group by status })
           │      │      ├─► Product.findAll({ group by status })
           │      │      └─► Transaction.findAll({ group by status })
           │      │
           │      ├─► Get Recent Orders:
           │      │      └─► Order.findAll({ limit: 10, order: DESC })
           │      │
           │      └─► Return seller + metrics + recentOrders
           │
           └─► Response: { seller: {...}, metrics: {...}, recentOrders: [...] }
```

---

### 3️⃣ Suspend Seller

```
Admin UI
   │
   └─► PATCH /api/admin/sellers/123/suspend
       Body: { suspend: true, reason: "Policy violation" }
           │
           ├─► Auth Middleware
           │
           ├─► sellerManagement.controller.suspendSeller()
           │      │
           │      ├─► User.findByPk(123)
           │      │
           │      ├─► Update:
           │      │      ├─► isSellerSuspended = true
           │      │      ├─► suspendedRoles += ["seller"]
           │      │      └─► banReason = "Policy violation"
           │      │
           │      ├─► user.save()
           │      │
           │      └─► (Optional) Trigger notifications/emails
           │
           └─► Response: { success: true, message: "Seller suspended" }
```

---

## 🗄️ Database Relationships

```
┌──────────────┐
│     User     │  1:1
│              ├─────────► SellerProfile
│              │               │
│              │               ├─ Business Verification
│              │               ├─ Performance Metrics
│              │               ├─ Financial Tracking
│              │               ├─ Warnings & Sanctions
│              │               └─ Analytics
│              │
│              │  1:Many
│              ├─────────► SellerPayout
│              │               │
│              │               └─ Withdrawal requests
│              │
│              │  1:Many
│              ├─────────► SellerPerformanceLog
│              │               │
│              │               └─ Historical snapshots
│              │
│              │  1:1
│              ├─────────► Wallet
│              │
│              │  1:Many
│              ├─────────► Product (as seller)
│              │
│              │  1:Many
│              ├─────────► Order (as seller)
│              │
│              │  1:Many
│              └─────────► Transaction
│
└──────────────┘
```

---

## 📊 Metrics Calculation Flow

```
┌────────────────────────────────────────┐
│      Seller Performance Metrics        │
└────────────────────────────────────────┘
                   │
       ┌───────────┼───────────┐
       │           │           │
       ▼           ▼           ▼
┌──────────┐ ┌──────────┐ ┌──────────┐
│  Sales   │ │  Orders  │ │ Products │
│ Metrics  │ │ Metrics  │ │ Metrics  │
└──────────┘ └──────────┘ └──────────┘
       │           │           │
       ├─► SUM(Order.total WHERE status='completed')
       ├─► COUNT(Order.id GROUP BY status)
       ├─► AVG(Order.total)
       ├─► COUNT(Product.id WHERE status='active')
       │
       ▼
┌────────────────────────────────────────┐
│         Financial Metrics              │
├────────────────────────────────────────┤
│ • Total Earnings = SUM(Transaction)    │
│ • Pending = SUM WHERE status='pending' │
│ • Available = Wallet.balance           │
│ • Withdrawals = SUM(SellerPayout)      │
└────────────────────────────────────────┘
       │
       ▼
┌────────────────────────────────────────┐
│      Performance Scores                │
├────────────────────────────────────────┤
│ Health Score = f(                      │
│   cancellationRate,                    │
│   defectRate,                          │
│   responseRate,                        │
│   strikes,                             │
│   warnings,                            │
│   rating                               │
│ )                                      │
│                                        │
│ Tier = f(                              │
│   totalSales,                          │
│   totalOrders,                         │
│   avgRating                            │
│ )                                      │
└────────────────────────────────────────┘
```

---

## 🔐 Security Architecture

```
┌────────────────────────────────────────┐
│          HTTP Request                  │
│   Authorization: Bearer <JWT_TOKEN>    │
└────────────────┬───────────────────────┘
                 │
                 ▼
         ┌───────────────┐
         │ JWT Validation │
         │  (auth mw)     │
         └───────┬───────┘
                 │
                 ▼ Decoded User
         ┌───────────────┐
         │ Role Check    │
         │  (adminOnly)  │
         └───────┬───────┘
                 │
     ┌───────────┴───────────┐
     │ Is Admin or SuperAdmin? │
     └───────────┬───────────┘
                 │
        Yes      │      No
         ▼       │       ▼
    ┌────────┐  │  ┌─────────┐
    │ Allow  │  │  │ 403 Deny │
    │ Request│  │  └─────────┘
    └────────┘  │
                 ▼
         ┌───────────────┐
         │ Execute       │
         │ Controller    │
         │ Function      │
         └───────┬───────┘
                 │
                 ▼
         ┌───────────────┐
         │ Query Database│
         │ (Sanitized)   │
         └───────┬───────┘
                 │
                 ▼
         ┌───────────────┐
         │ Format &      │
         │ Return Data   │
         └───────────────┘
```

---

## 🔄 Integration Points

```
┌────────────────────────────────────────────────────────────┐
│              Seller Management System                       │
└────────────────────────────────────────────────────────────┘
              │                    │                    │
      ┌───────┴────────┐  ┌────────┴────────┐  ┌──────┴──────┐
      │                │  │                 │  │             │
      ▼                ▼  ▼                 ▼  ▼             ▼
┌──────────┐    ┌──────────────┐    ┌──────────────┐  ┌──────────┐
│   User   │    │   Product    │    │    Order     │  │  Wallet  │
│Management│    │  Management  │    │  Management  │  │  System  │
└──────────┘    └──────────────┘    └──────────────┘  └──────────┘
      │                │                    │                │
      └────────────────┴────────────────────┴────────────────┘
                                │
                    ┌───────────┴────────────┐
                    │                        │
                    ▼                        ▼
            ┌───────────────┐      ┌──────────────┐
            │ Notifications │      │  Analytics   │
            │    System     │      │   Dashboard  │
            └───────────────┘      └──────────────┘
```

---

## 📈 Scalability Considerations

```
Current Implementation:
┌────────────────────────────────────────┐
│  Single Database (SQLite/MySQL)        │
│  Direct Query Pattern                  │
│  No Caching                            │
└────────────────────────────────────────┘

Future Scaling Options:
┌────────────────────────────────────────┐
│  Add Redis Caching Layer               │
│  ├─ Cache seller metrics (TTL: 5min)   │
│  ├─ Cache analytics (TTL: 1hr)         │
│  └─ Invalidate on updates              │
└────────────────────────────────────────┘

┌────────────────────────────────────────┐
│  Background Job Queue                  │
│  ├─ Calculate metrics daily            │
│  ├─ Generate performance logs          │
│  ├─ Send notification emails           │
│  └─ Update seller tiers                │
└────────────────────────────────────────┘

┌────────────────────────────────────────┐
│  Read Replicas for Analytics           │
│  ├─ Main DB for writes                 │
│  └─ Read replica for heavy analytics   │
└────────────────────────────────────────┘
```

---

## 🎯 Component Responsibilities

| Component | Responsibility | Complexity |
|-----------|---------------|------------|
| **Models** | Data structure & validation | Low |
| **Controllers** | Business logic & orchestration | Medium |
| **Routes** | HTTP endpoint mapping | Low |
| **Middleware** | Auth & authorization | Low |
| **Database** | Data persistence | Low |
| **Frontend** | UI & user interaction | High (TBD) |

---

## 🧪 Testing Strategy

```
Unit Tests (Future):
├── Model validations
├── Controller functions
└── Utility functions

Integration Tests (Future):
├── API endpoint responses
├── Database operations
└── Authentication flow

Current Testing:
└── Manual system verification
    ├── Model loading ✅
    ├── Table creation ✅
    ├── Associations ✅
    └── Basic queries ✅
```

---

## 📦 Deployment Checklist

- [x] Models created
- [x] Controllers implemented
- [x] Routes registered
- [x] Migration created
- [x] Migration executed
- [x] System tested
- [x] Documentation written
- [ ] Frontend UI built
- [ ] Email notifications configured
- [ ] Background jobs set up
- [ ] Production deployment
- [ ] Monitoring configured

---

## 🚀 Next Steps

1. **Build Admin UI**
   - Create React/Vue components
   - Implement API calls
   - Design dashboard layout

2. **Add Automation**
   - Cron jobs for metrics
   - Performance snapshots
   - Email notifications

3. **Enhance Features**
   - Payout processing
   - Dispute management
   - Performance reports

4. **Monitor & Optimize**
   - Add logging
   - Performance monitoring
   - Query optimization

---

This architecture provides a solid foundation for comprehensive seller management while remaining extensible for future enhancements! 🎉
