# Seller Business Type Backfill Guide

## Overview
This backfill script analyzes historical order data to automatically determine and update what each seller sells (products, fastfood, or services) in your platform.

## What It Does

### 1. **Seller Identification**
- Finds all users with 'seller' role
- Checks both `role` field and `roles` JSON array

### 2. **Historical Order Analysis**
For each seller, the script:
- Retrieves all order items from non-cancelled/failed orders
- Categorizes items into: Products, FastFood, or Services
- Calculates revenue and order counts per category
- Identifies unique items sold

### 3. **User Table Updates**
Updates the following fields in the `User` table:
- `sellsProducts` - Boolean (true if seller has product orders)
- `sellsFastFood` - Boolean (true if seller has fastfood orders)
- `offersServices` - Boolean (true if seller has service orders)

### 4. **Item Linking**
Ensures proper foreign key relationships:
- Updates `Product.sellerId` for all products in seller's orders
- Updates `FastFood.sellerId` for all fastfood items in seller's orders
- Updates `Service.sellerId` for all services in seller's orders

### 5. **SellerProfile Creation/Update**
Creates or updates `SellerProfile` record with:
- Total sales revenue
- Total order count
- Active listings count
- Comprehensive metadata including:
  - Business type breakdown
  - Item counts per category
  - Revenue per category
  - Order counts per category

### 6. **Performance Logging**
Creates a `SellerPerformanceLog` entry documenting the backfill analysis.

## Usage

### Run the Script
```bash
cd backend
node scripts/backfill-seller-business-types.js
```

### Expected Output
```
╔════════════════════════════════════════════════════════════════╗
║   SELLER BUSINESS TYPE BACKFILL - Historical Order Analysis   ║
╚════════════════════════════════════════════════════════════════╝

📊 Step 1: Identifying sellers...
   Found 25 sellers

🔍 Step 2: Analyzing seller order history...

   Processing: John's Store (ID: 45)
      Business Types: 📦 Products (15 items, 42 orders)
      Total Revenue: KES 125,500.00 from 42 orders
      ✓ Linked 15 products
      ✓ Updated SellerProfile

   Processing: Mary's Kitchen (ID: 67)
      Business Types: 🍔 FastFood (8 items, 23 orders), 📦 Products (3 items, 5 orders)
      Total Revenue: KES 85,300.00 from 28 orders
      ✓ Linked 3 products
      ✓ Linked 8 fastfood items
      ✓ Created SellerProfile

...

╔════════════════════════════════════════════════════════════════╗
║                      BACKFILL COMPLETE                         ║
╚════════════════════════════════════════════════════════════════╝

📊 SUMMARY STATISTICS:
   Total Sellers: 25
   Sellers Updated: 23
   Total Orders Analyzed: 456

🏪 BUSINESS TYPE BREAKDOWN:
   Sellers with Products: 15
   Sellers with FastFood: 12
   Sellers with Services: 8
   Sellers with Multiple Types: 10

🔗 ITEMS LINKED:
   Products: 142
   FastFood Items: 89
   Services: 34

📝 PROFILES:
   Profiles Created: 18
   Profiles Updated: 5

⏱️  Execution Time: 3.45s

✅ Backfill completed successfully!
```

## What Gets Updated

### User Table Fields
```javascript
{
  sellsProducts: true,      // If seller has product order history
  sellsFastFood: false,     // If seller has fastfood order history
  offersServices: false     // If seller has service order history
}
```

### SellerProfile Record
```javascript
{
  userId: 45,
  totalSales: 125500.00,
  totalOrders: 42,
  activeListings: 15,
  metadata: {
    businessTypes: {
      products: true,
      fastfood: false,
      services: false
    },
    itemCounts: {
      products: 15,
      fastfood: 0,
      services: 0
    },
    revenue: {
      total: 125500.00,
      products: 125500.00,
      fastfood: 0,
      services: 0
    },
    orders: {
      total: 42,
      products: 42,
      fastfood: 0,
      services: 0
    }
  }
}
```

## Benefits

### 1. **Accurate Seller Categorization**
- Automatically categorizes sellers based on actual sales history
- No manual data entry required
- Reflects real business activity

### 2. **Better Admin Visibility**
- Admin can now see exactly what each seller offers
- SellerInventoryModal will show relevant tabs only
- Proper filtering and reporting

### 3. **Proper Data Relationships**
- Ensures all items are linked to correct sellers
- Maintains referential integrity
- Enables proper earnings attribution

### 4. **Historical Analytics**
- Creates comprehensive performance logs
- Tracks revenue breakdown by category
- Provides baseline metrics for future analysis

## Safety Features

- **Non-Destructive**: Only updates necessary fields
- **Transaction-Safe**: Each seller processed independently
- **Error Handling**: Continues processing even if individual seller fails
- **Detailed Logging**: Shows progress and identifies any issues
- **Excludes Failed Orders**: Only counts successful/completed orders

## After Running

### Verify Results
1. Check the console output for summary statistics
2. Review any errors reported
3. Verify seller data in admin dashboard

### Test Functionality
1. Navigate to Users → Sellers → All Sellers
2. Click Actions → View History on any seller
3. Verify that:
   - Correct tabs appear (Products/FastFood/Services)
   - Item counts match expected values
   - Revenue breakdown is accurate

### Frontend Integration
The SellerInventoryModal will now:
- Auto-select the first relevant tab based on seller's business type
- Show only tabs for categories the seller actually offers
- Display accurate item counts and earnings

## Troubleshooting

### No Orders Found
If a seller has no order history:
- They will be skipped (warning logged)
- Their fields remain at default values
- Create orders or manually update their business type

### Items Not Linked
If items aren't linking properly:
- Verify `OrderItem.sellerId` is populated correctly
- Check that Product/FastFood/Service tables have `sellerId` column
- Ensure items exist in respective tables

### Profile Creation Fails
If SellerProfile creation fails:
- Check that SellerProfile table exists
- Verify user has proper seller role
- Review error logs for specific issues

## Related Features

### Frontend Components
- `SellerInventoryModal.jsx` - Displays seller inventory by category
- `SellerManagement.jsx` - Seller list with business type indicators
- `SendMessageModal.jsx` - In-app messaging to sellers

### Backend Endpoints
These may need to be created if not exist:
- `GET /api/admin/products?sellerId={id}` - Get seller's products
- `GET /api/admin/fastfood?sellerId={id}` - Get seller's fastfood
- `GET /api/admin/services?sellerId={id}` - Get seller's services
- `GET /api/admin/sellers/{id}/earnings` - Get earnings breakdown

### Database Tables
- `User` - Main seller information
- `SellerProfile` - Extended seller analytics
- `SellerPerformanceLog` - Historical performance data
- `OrderItem` - Links orders to items and sellers
- `Product`, `FastFood`, `Service` - Item tables

## Future Enhancements

1. **Incremental Updates**: Run script on cron to update new sellers
2. **Real-time Updates**: Update flags when new orders are created
3. **Advanced Analytics**: Calculate trending categories, seasonal patterns
4. **Seller Dashboard**: Show business type breakdown to sellers
5. **Commission Calculation**: Use business types for category-specific fees

## Support

If you encounter issues:
1. Check the error logs in console output
2. Verify database schema matches expected structure
3. Ensure all required tables and columns exist
4. Review OrderItem data for proper sellerId attribution

---

**Last Updated**: December 27, 2024
**Script Version**: 1.0.0
**Author**: Comrades Platform Development Team
