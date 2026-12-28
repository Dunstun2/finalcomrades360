# Seller Management API - Quick Reference

> **Base URL:** `/api/admin/sellers`  
> **Auth:** All endpoints require Admin authentication via Bearer token

---

## 📋 Endpoints Overview

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/sellers` | List all sellers with filters |
| `GET` | `/api/admin/sellers/analytics` | Platform seller analytics |
| `GET` | `/api/admin/sellers/:sellerId` | Detailed seller view |
| `GET` | `/api/admin/sellers/:sellerId/products` | Seller's products |
| `GET` | `/api/admin/sellers/:sellerId/orders` | Seller's orders |
| `GET` | `/api/admin/sellers/:sellerId/transactions` | Seller's earnings |
| `PATCH` | `/api/admin/sellers/:sellerId/suspend` | Suspend/unsuspend |
| `PATCH` | `/api/admin/sellers/:sellerId/verify` | Verify/unverify |

---

## 🔍 List All Sellers

```http
GET /api/admin/sellers?search=john&status=active&page=1&limit=20
```

### Query Parameters
- `search` - Search name/email/phone/business
- `status` - `active` | `suspended` | `deactivated`
- `tier` - `bronze` | `silver` | `gold` | `platinum`
- `verified` - `true` | `false`
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20)
- `sortBy` - Field to sort by (default: `createdAt`)
- `sortOrder` - `ASC` | `DESC` (default: `DESC`)

### Response
```json
{
  "success": true,
  "sellers": [
    {
      "id": 1,
      "name": "John Doe",
      "email": "john@example.com",
      "phone": "+254712345678",
      "businessName": "John's Store",
      "isVerified": true,
      "metrics": {
        "totalOrders": 150,
        "totalSales": 50000.00,
        "totalProducts": 25,
        "pendingEarnings": 5000.00,
        "availableBalance": 10000.00
      }
    }
  ],
  "pagination": {
    "total": 100,
    "page": 1,
    "limit": 20,
    "totalPages": 5
  }
}
```

---

## 👤 Get Seller Details

```http
GET /api/admin/sellers/123
```

### Response
```json
{
  "success": true,
  "seller": {
    "id": 123,
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "+254712345678",
    "businessName": "John's Store",
    "businessAddress": "123 Main St, Nairobi",
    "isVerified": true,
    "createdAt": "2024-01-15T10:30:00Z",
    "wallet": {
      "balance": 10000.00,
      "pendingBalance": 5000.00
    }
  },
  "metrics": {
    "sales": {
      "total": 50000.00,
      "completed": 45000.00,
      "delivered": 48000.00,
      "cancelled": 5,
      "averageOrderValue": 333.33
    },
    "orders": {
      "total": 150,
      "byStatus": {
        "completed": 120,
        "pending": 15,
        "cancelled": 5
      }
    },
    "products": {
      "total": 25,
      "byStatus": {
        "active": 20,
        "inactive": 5
      }
    },
    "financial": {
      "totalEarnings": 45000.00,
      "pending": 5000.00,
      "completed": 40000.00,
      "availableBalance": 10000.00
    }
  },
  "recentOrders": [...]
}
```

---

## 📦 Get Seller Products

```http
GET /api/admin/sellers/123/products?status=active&page=1&limit=20
```

### Query Parameters
- `status` - `active` | `inactive` | `out_of_stock`
- `page` - Page number
- `limit` - Items per page

---

## 📋 Get Seller Orders

```http
GET /api/admin/sellers/123/orders?status=completed&page=1&limit=20
```

### Query Parameters
- `status` - `pending` | `confirmed` | `completed` | `cancelled`
- `page` - Page number
- `limit` - Items per page

---

## 💰 Get Seller Transactions

```http
GET /api/admin/sellers/123/transactions?type=credit&status=completed
```

### Query Parameters
- `status` - `pending` | `completed` | `failed`
- `type` - `credit` | `debit`
- `page` - Page number
- `limit` - Items per page

---

## 🚫 Suspend Seller

```http
PATCH /api/admin/sellers/123/suspend
Content-Type: application/json

{
  "suspend": true,
  "reason": "Multiple policy violations"
}
```

### Request Body
```json
{
  "suspend": true,          // true to suspend, false to unsuspend
  "reason": "Reason text"   // Required when suspending
}
```

### Response
```json
{
  "success": true,
  "message": "Seller suspended successfully",
  "seller": {
    "id": 123,
    "name": "John Doe",
    "isSellerSuspended": true,
    "suspendedRoles": ["seller"]
  }
}
```

---

## ✅ Verify Seller

```http
PATCH /api/admin/sellers/123/verify
Content-Type: application/json

{
  "verified": true
}
```

### Request Body
```json
{
  "verified": true  // true to verify, false to unverify
}
```

### Response
```json
{
  "success": true,
  "message": "Seller verified successfully",
  "seller": {
    "id": 123,
    "name": "John Doe",
    "isVerified": true
  }
}
```

---

## 📊 Get Analytics

```http
GET /api/admin/sellers/analytics
```

### Response
```json
{
  "success": true,
  "analytics": {
    "totalSellers": 500,
    "activeSellers": 450,
    "suspendedSellers": 10,
    "verifiedSellers": 200,
    "topSellers": [
      {
        "seller": {
          "id": 1,
          "name": "John Doe",
          "businessName": "John's Store",
          "email": "john@example.com"
        },
        "totalOrders": 1500,
        "totalSales": 500000.00
      }
    ]
  }
}
```

---

## 🔐 Authentication

All requests must include an admin Bearer token:

```http
Authorization: Bearer YOUR_ADMIN_JWT_TOKEN
```

### Get Token
Login as admin first:
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "admin@example.com",
  "password": "admin_password"
}
```

---

## 📝 Error Responses

### 401 Unauthorized
```json
{
  "success": false,
  "message": "Authentication required"
}
```

### 403 Forbidden
```json
{
  "success": false,
  "message": "Admin access required"
}
```

### 404 Not Found
```json
{
  "success": false,
  "message": "Seller not found"
}
```

### 500 Server Error
```json
{
  "success": false,
  "message": "Failed to fetch sellers",
  "error": "Detailed error message"
}
```

---

## 💡 Tips

1. **Search** - Use `search` param to find sellers by name, email, phone, or business name
2. **Filter** - Combine filters: `?status=active&verified=true`
3. **Sort** - Sort by any field: `?sortBy=totalSales&sortOrder=DESC`
4. **Pagination** - Always handle pagination for large datasets
5. **Metrics** - Use seller details endpoint for comprehensive metrics
6. **Bulk Actions** - For bulk operations, make individual requests (can be parallelized)

---

## 🔗 Related Endpoints

### User Management (Already exists)
- `GET /api/admin/users` - All users including sellers
- `PATCH /api/admin/users/:userId` - Update user details
- `DELETE /api/admin/users/:userId` - Delete user

### Product Management (Already exists)
- `GET /api/products` - View seller products
- `PATCH /api/products/:productId` - Edit products

### Order Management (Already exists)
- `GET /api/orders` - View all orders
- `PATCH /api/orders/:orderId` - Update order status

---

## 📚 Full Documentation

For complete documentation including:
- Database schema
- Model associations
- Security details
- Implementation notes

See: `backend/modules/sellers/README.md`

---

## 🧪 Testing

Test the system:
```bash
cd backend
node test-seller-management.js
```

Start server:
```bash
npm run dev
```

---

**Quick Start Checklist:**
- [x] Migration run (`node run-seller-migration.js`)
- [x] Server started (`npm run dev`)
- [x] Admin token obtained (`POST /api/auth/login`)
- [ ] Test endpoint (`GET /api/admin/sellers`)
- [ ] Build admin UI dashboard
