# 🚀 Quick Start - Seller Management System

## ⚡ 5-Minute Setup Guide

### Step 1: Run the Migration (30 seconds)
```bash
cd backend
node run-seller-migration.js
```

Expected output:
```
✅ Seller Management tables created successfully.
```

---

### Step 2: Verify Installation (10 seconds)
```bash
node test-seller-management.js
```

Expected output:
```
✅ All tests passed! Seller Management System is ready.
```

---

### Step 3: Start the Server (10 seconds)
```bash
npm run dev
```

Server should start on port 4000.

---

### Step 4: Get Admin Token (30 seconds)

**Option A: Using cURL**
```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "your_admin_email@example.com",
    "password": "your_admin_password"
  }'
```

**Option B: Using Postman/Thunder Client**
```
POST http://localhost:4000/api/auth/login
Content-Type: application/json

{
  "email": "admin@example.com",
  "password": "admin_password"
}
```

Copy the returned JWT token.

---

### Step 5: Test Your First API Call (30 seconds)

**List all sellers:**
```bash
curl -X GET "http://localhost:4000/api/admin/sellers?page=1&limit=10" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN_HERE"
```

**Expected response:**
```json
{
  "success": true,
  "sellers": [
    {
      "id": 1,
      "name": "John Doe",
      "email": "john@example.com",
      "businessName": "John's Store",
      "metrics": {
        "totalOrders": 150,
        "totalSales": 50000.00,
        "totalProducts": 25
      }
    }
  ],
  "pagination": {
    "total": 6,
    "page": 1,
    "limit": 10,
    "totalPages": 1
  }
}
```

---

## 🎯 Common Use Cases

### View Specific Seller Details
```bash
curl -X GET "http://localhost:4000/api/admin/sellers/1" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Suspend a Seller
```bash
curl -X PATCH "http://localhost:4000/api/admin/sellers/1/suspend" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "suspend": true,
    "reason": "Policy violation - selling prohibited items"
  }'
```

### Verify a Seller (Give Badge)
```bash
curl -X PATCH "http://localhost:4000/api/admin/sellers/1/verify" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "verified": true
  }'
```

### Get Platform Analytics
```bash
curl -X GET "http://localhost:4000/api/admin/sellers/analytics" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## 🔧 Troubleshooting

### ❌ "Migration failed"
**Solution:** Make sure database.sqlite exists
```bash
cd backend
ls database.sqlite
```

### ❌ "Authentication required"
**Solution:** Get a fresh JWT token - they expire after 24 hours
```bash
# Login again
curl -X POST http://localhost:4000/api/auth/login ...
```

### ❌ "Admin access required"
**Solution:** Make sure your user has admin or superadmin role
```sql
-- Check your role in database
SELECT id, email, role, roles FROM User WHERE email='your@email.com';
```

### ❌ "Seller not found"
**Solution:** Use a valid seller ID (check existing sellers first)
```bash
curl -X GET "http://localhost:4000/api/admin/sellers" -H "Authorization: Bearer TOKEN"
```

### ❌ Server won't start
**Solution:** Check if port 4000 is already in use
```bash
# Windows
netstat -ano | findstr :4000

# Mac/Linux
lsof -i :4000
```

---

## 📝 Quick Reference Card

### All Endpoints
```
GET    /api/admin/sellers                       List sellers
GET    /api/admin/sellers/analytics             Platform stats
GET    /api/admin/sellers/:id                   Seller details
GET    /api/admin/sellers/:id/products          Seller's products
GET    /api/admin/sellers/:id/orders            Seller's orders
GET    /api/admin/sellers/:id/transactions      Seller's finances
PATCH  /api/admin/sellers/:id/suspend           Suspend/unsuspend
PATCH  /api/admin/sellers/:id/verify            Verify/unverify
```

### Common Filters (GET /sellers)
```
?search=john          Search name/email/phone/business
?status=active        Filter: active/suspended/deactivated
?verified=true        Only verified sellers
?page=1&limit=20      Pagination
?sortBy=totalSales    Sort by field
?sortOrder=DESC       Sort direction
```

---

## 🎨 Test Scenarios

### Scenario 1: Find Top Sellers
```bash
curl -X GET "http://localhost:4000/api/admin/sellers?sortBy=totalSales&sortOrder=DESC&limit=5" \
  -H "Authorization: Bearer TOKEN"
```

### Scenario 2: Find Suspended Sellers
```bash
curl -X GET "http://localhost:4000/api/admin/sellers?status=suspended" \
  -H "Authorization: Bearer TOKEN"
```

### Scenario 3: Search for Specific Seller
```bash
curl -X GET "http://localhost:4000/api/admin/sellers?search=john" \
  -H "Authorization: Bearer TOKEN"
```

### Scenario 4: Review Seller Performance
```bash
# Get detailed metrics
curl -X GET "http://localhost:4000/api/admin/sellers/1" \
  -H "Authorization: Bearer TOKEN"

# Check their orders
curl -X GET "http://localhost:4000/api/admin/sellers/1/orders?status=completed" \
  -H "Authorization: Bearer TOKEN"

# Check their earnings
curl -X GET "http://localhost:4000/api/admin/sellers/1/transactions?type=credit" \
  -H "Authorization: Bearer TOKEN"
```

---

## 📊 Sample Data You'll See

### Seller List Response
```json
{
  "success": true,
  "sellers": [
    {
      "id": 1,
      "name": "Jane Smith",
      "email": "jane@example.com",
      "phone": "+254712345678",
      "businessName": "Jane's Kitchen",
      "isVerified": true,
      "isSellerSuspended": false,
      "metrics": {
        "totalOrders": 85,
        "totalSales": 125000.50,
        "totalProducts": 15,
        "pendingEarnings": 12500.00,
        "availableBalance": 50000.00
      }
    }
  ]
}
```

### Seller Details Response
```json
{
  "success": true,
  "seller": {
    "id": 1,
    "name": "Jane Smith",
    "businessAddress": "123 Market St, Nairobi",
    "businessCounty": "Nairobi",
    "businessTown": "Westlands",
    "createdAt": "2024-01-15T10:30:00Z",
    "wallet": {
      "balance": 50000.00,
      "pendingBalance": 12500.00
    }
  },
  "metrics": {
    "sales": {
      "total": 125000.50,
      "completed": 120000.00,
      "averageOrderValue": 1470.59
    },
    "orders": {
      "total": 85,
      "byStatus": {
        "completed": 75,
        "pending": 5,
        "cancelled": 5
      }
    },
    "products": {
      "total": 15,
      "byStatus": {
        "active": 12,
        "inactive": 3
      }
    }
  }
}
```

### Analytics Response
```json
{
  "success": true,
  "analytics": {
    "totalSellers": 25,
    "activeSellers": 22,
    "suspendedSellers": 2,
    "verifiedSellers": 15,
    "topSellers": [
      {
        "seller": {
          "id": 1,
          "name": "Jane Smith",
          "businessName": "Jane's Kitchen"
        },
        "totalOrders": 85,
        "totalSales": 125000.50
      }
    ]
  }
}
```

---

## ✅ Verification Checklist

After setup, verify:

- [ ] Migration created tables successfully
- [ ] Test script passes all checks
- [ ] Server starts without errors
- [ ] Can login and get JWT token
- [ ] Can list all sellers
- [ ] Can view seller details
- [ ] Can suspend a seller
- [ ] Can verify a seller
- [ ] Can view analytics

If all checked, you're ready to go! 🎉

---

## 📚 Next Steps

1. **Build Frontend UI**
   - Read: `SELLER_MANAGEMENT_API_QUICK_REF.md`
   - Use API endpoints to build admin dashboard

2. **Add Automation**
   - Schedule daily metrics calculation
   - Set up email notifications
   - Create performance snapshots

3. **Customize**
   - Adjust seller tier thresholds
   - Configure payout rules
   - Set warning/strike limits

4. **Monitor**
   - Track API response times
   - Monitor database performance
   - Log admin actions

---

## 🆘 Need Help?

**Documentation Files:**
- `IMPLEMENTATION_SUMMARY.md` - What was built
- `SELLER_MANAGEMENT_API_QUICK_REF.md` - API reference
- `SELLER_MANAGEMENT_ARCHITECTURE.md` - System design
- `backend/modules/sellers/README.md` - Technical docs

**Common Issues:**
- Authentication problems → Check JWT token
- Permission denied → Verify admin role
- Data not showing → Check database has sellers
- Server errors → Check server logs

---

## 🎓 Learning Resources

**Understanding the Code:**
1. Start with models: `backend/modules/sellers/models/`
2. Read controller: `backend/modules/sellers/controllers/`
3. Check routes: `backend/modules/sellers/routes/`

**Testing in Postman:**
1. Import collection (create from API reference)
2. Set environment variable for JWT token
3. Test each endpoint

**Building Frontend:**
1. Use fetch/axios to call endpoints
2. Parse JSON responses
3. Display in React/Vue components

---

## 🏁 You're Ready!

The Seller Management System is now **production-ready**. You have:
- ✅ 3 database models
- ✅ 8 admin endpoints
- ✅ Comprehensive metrics tracking
- ✅ Security & authentication
- ✅ Complete documentation

**Time to start building your admin UI!** 🚀

---

**Questions?** Check the documentation or test the APIs to explore capabilities.

**Happy managing! 🎉**
