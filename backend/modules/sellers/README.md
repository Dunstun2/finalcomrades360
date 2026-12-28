# Seller Management System

A comprehensive seller management module for Comrades360 platform, providing admins with detailed oversight of seller profiles, performance metrics, earnings, and business operations.

## Features Implemented

### 1. **SellerProfile Model**
Complete seller business profile tracking including:

#### Business Verification & Compliance
- Business registration number
- Tax identification number (TIN/VAT)
- Business license verification (upload, approve/reject)
- KYC (Know Your Customer) status tracking
- Compliance score (0-100)

#### Performance Metrics
- Total sales amount (all time)
- Total orders fulfilled
- Total active products
- Average rating (0-5 stars)
- Total reviews received
- Response time (minutes)
- Response rate (%)

#### Order Fulfillment Metrics
- On-time delivery rate (%)
- Order cancellation rate (%)
- Order defect rate (%)
- Return rate (%)

#### Financial Tracking
- Total earnings (after commissions)
- Pending earnings
- Available balance
- Total withdrawals
- Total commissions paid
- Last payout date

#### Payout Management
- Payout method (M-Pesa, Bank Transfer, PayPal)
- Encrypted payout details
- Minimum payout threshold

#### Warnings & Sanctions
- Warning count and history
- Strike count (3 strikes = suspension)
- Temporary restrictions with expiry
- Restriction reasons

#### Seller Tiers & Status
- Seller tier (Bronze, Silver, Gold, Platinum) - auto-calculated based on performance
- Verified seller badge
- Featured seller status
- Account health score (0-100)

#### Analytics
- Profile views
- Product views
- Conversion rate (%)
- Repeat customer rate (%)

#### Admin Tools
- Internal admin notes
- Custom tags for categorization
- Last activity tracking
- Profile completeness percentage

---

### 2. **SellerPayout Model**
Track all seller withdrawal/payout requests:
- Amount, method, status
- Recipient details (encrypted)
- Transaction references
- Failure reasons
- Admin processor tracking
- Processing timestamps
- Admin notes

---

### 3. **SellerPerformanceLog Model**
Historical performance snapshots:
- Period-based tracking (daily, weekly, monthly)
- Sales metrics for period
- Order counts and values
- Earnings and commissions
- Performance rates (cancellation, return)
- Review metrics
- Traffic and conversion data
- Full snapshot of seller profile at period end

---

## API Endpoints (Admin Only)

All endpoints require authentication and admin role.

### GET `/api/admin/sellers`
Get all sellers with filtering and pagination

**Query Parameters:**
- `search` - Search by name, email, phone, business name
- `status` - Filter: `active`, `suspended`, `deactivated`
- `tier` - Filter by seller tier
- `verified` - Filter verified sellers
- `page` - Page number (default: 1)
- `limit` - Results per page (default: 20)
- `sortBy` - Sort field (default: `createdAt`)
- `sortOrder` - `ASC` or `DESC` (default: `DESC`)

**Response:**
```json
{
  "success": true,
  "sellers": [
    {
      "id": 1,
      "name": "John Doe",
      "email": "john@example.com",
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

### GET `/api/admin/sellers/:sellerId`
Get detailed seller information with comprehensive metrics

**Response:**
```json
{
  "success": true,
  "seller": {
    "id": 1,
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "+254712345678",
    "businessName": "John's Store",
    "isVerified": true,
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

### GET `/api/admin/sellers/:sellerId/products`
Get all products for a specific seller

**Query Parameters:**
- `status` - Filter by product status
- `page` - Page number
- `limit` - Results per page

---

### GET `/api/admin/sellers/:sellerId/orders`
Get all orders for a specific seller

**Query Parameters:**
- `status` - Filter by order status
- `page` - Page number
- `limit` - Results per page

---

### GET `/api/admin/sellers/:sellerId/transactions`
Get all transactions/earnings for a seller

**Query Parameters:**
- `status` - Transaction status
- `type` - `credit` or `debit`
- `page` - Page number
- `limit` - Results per page

---

### PATCH `/api/admin/sellers/:sellerId/suspend`
Suspend or unsuspend a seller

**Body:**
```json
{
  "suspend": true,
  "reason": "Multiple customer complaints"
}
```

---

### PATCH `/api/admin/sellers/:sellerId/verify`
Mark seller as verified (badge)

**Body:**
```json
{
  "verified": true
}
```

---

### GET `/api/admin/sellers/analytics`
Get overall seller analytics dashboard

**Response:**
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
          "businessName": "John's Store"
        },
        "totalOrders": 1500,
        "totalSales": 500000.00
      }
    ]
  }
}
```

---

## Database Schema

### SellerProfile Table
```sql
CREATE TABLE SellerProfile (
  id INT PRIMARY KEY AUTO_INCREMENT,
  userId INT UNIQUE NOT NULL,
  
  -- Business Verification
  businessRegistrationNumber VARCHAR(255),
  taxIdentificationNumber VARCHAR(255),
  businessLicenseUrl TEXT,
  businessLicenseStatus ENUM('none', 'pending', 'approved', 'rejected'),
  kycStatus ENUM('none', 'pending', 'approved', 'rejected'),
  
  -- Performance
  totalSales DECIMAL(12,2) DEFAULT 0.00,
  totalOrders INT DEFAULT 0,
  averageRating DECIMAL(3,2),
  
  -- Financial
  totalEarnings DECIMAL(12,2) DEFAULT 0.00,
  pendingEarnings DECIMAL(12,2) DEFAULT 0.00,
  availableBalance DECIMAL(12,2) DEFAULT 0.00,
  
  -- Status
  sellerTier ENUM('bronze', 'silver', 'gold', 'platinum') DEFAULT 'bronze',
  accountHealthScore INT DEFAULT 100,
  
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP
);
```

---

## Usage Examples

### Admin Dashboard - View All Sellers
```javascript
// Fetch all active verified sellers sorted by sales
const response = await fetch('/api/admin/sellers?status=active&verified=true&sortBy=totalSales&sortOrder=DESC', {
  headers: {
    'Authorization': `Bearer ${adminToken}`
  }
});
const { sellers } = await response.json();
```

### View Seller Details
```javascript
const response = await fetch(`/api/admin/sellers/${sellerId}`, {
  headers: {
    'Authorization': `Bearer ${adminToken}`
  }
});
const { seller, metrics } = await response.json();
```

### Suspend a Seller
```javascript
await fetch(`/api/admin/sellers/${sellerId}/suspend`, {
  method: 'PATCH',
  headers: {
    'Authorization': `Bearer ${adminToken}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    suspend: true,
    reason: 'Policy violation'
  })
});
```

---

## Migration

Run the migration to create tables:

```bash
cd backend
npm run migrate
```

Or manually:
```bash
node run-migration.js migrations/20250128000000-create-seller-management-tables.js
```

---

## Future Enhancements

Consider adding:
1. **Automated Performance Scoring** - Cron job to calculate metrics daily
2. **Email Notifications** - Alert sellers of warnings, suspensions, payouts
3. **Seller Dashboard API** - Let sellers view their own metrics
4. **Payout Processing** - Integrate with M-Pesa, PayPal APIs
5. **Review Management** - Link to ProductReview model for aggregated ratings
6. **Dispute Resolution** - Track and manage buyer-seller disputes
7. **Inventory Tracking** - Stock level monitoring and alerts
8. **Tax Reporting** - Generate 1099/tax forms for sellers
9. **Performance Reports** - PDF export of seller performance
10. **Multi-currency Support** - Handle international sellers

---

## Security Considerations

- All endpoints are protected with `auth` and `adminOnly` middleware
- Payout details stored as encrypted JSON
- Admin notes are internal-only (never exposed to sellers)
- Rate limiting applied to prevent abuse
- SQL injection protection via Sequelize ORM
- Input validation required on all endpoints

---

## Related Models

This module integrates with:
- **User** - Base user information and roles
- **Product** - Seller's product listings
- **Order** - Sales and fulfillment tracking
- **Transaction** - Financial transactions
- **Wallet** - Seller balance management
- **ProductReview** - Customer feedback
- **Commission** - Platform fee tracking

---

## Support

For issues or questions about this module:
1. Check the API endpoint responses for detailed error messages
2. Review the controller logic in `sellerManagement.controller.js`
3. Verify database migrations have been applied
4. Check that User model has seller role properly configured

---

**Author:** Kiro AI Assistant  
**Date:** January 2025  
**Version:** 1.0.0
