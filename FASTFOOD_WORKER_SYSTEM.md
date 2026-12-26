# FastFood Worker Management System

## Overview

This system allows kitchen owners (sellers) to assign individual workers to specific fastfood items. Each worker gets their own dashboard with notifications and can manage orders for their assigned items independently.

## Features

### 1. **Worker Assignment**
- Sellers can assign multiple workers to different fastfood items
- Each worker is responsible for a specific fastfood item
- Multiple workers can be assigned to the same kitchen (different items)

### 2. **Individual Notifications**
- Workers receive notifications through multiple channels:
  - **In-App**: Real-time dashboard notifications
  - **WhatsApp**: Order alerts via WhatsApp
  - **SMS**: Text message notifications
  - **Email**: Email notifications (optional)
- Sellers also receive notifications when:
  - A new order is placed
  - A worker accepts an order
  - A worker marks an order as packed

### 3. **Worker Dashboard**
- Dedicated dashboard for workers showing:
  - Assigned fastfood items
  - Pending orders
  - Accepted orders
  - Packed orders
- Real-time order updates
- Ability to toggle item availability
- Order acceptance and packing workflow

### 4. **Delivery Fee Differentiation**
- **Ready to Order**: Uses platform default delivery fee
- **Prepare on Order**: Has unique delivery fee set by superadmin
- Delivery fees are automatically calculated based on preparation type

## Database Schema

### FastFoodWorkers Table
```sql
- id: Primary key
- userId: Foreign key to User (worker account)
- sellerId: Foreign key to User (kitchen owner)
- fastFoodId: Foreign key to FastFoods
- name: Worker full name
- phone: Worker contact number
- email: Worker email (optional)
- notificationChannels: JSON (whatsapp, sms, email, inApp)
- isActive: Boolean
- permissions: JSON (viewOrders, acceptOrders, markReady, markPacked, toggleAvailability)
- createdAt, updatedAt
```

### FastFoods Table (Updated)
```sql
- prepareOnOrderDeliveryFee: Decimal (set by superadmin for made-to-order items)
- readyToOrderDeliveryFee: Decimal (optional, falls back to platform default)
```

### OrderItem Table (Updated)
```sql
- workerAcceptedAt: Timestamp
- workerAcceptedBy: Foreign key to FastFoodWorkers
- workerPackedAt: Timestamp
- workerPackedBy: Foreign key to FastFoodWorkers
- orderItemStatus: ENUM ('pending', 'accepted', 'preparing', 'ready', 'packed', 'delivered')
```

## API Endpoints

### Worker Management (Seller)

#### Create Worker
```http
POST /api/fast-food/workers
Authorization: Bearer {token}
Content-Type: application/json

{
  "fastFoodId": 1,
  "name": "John Doe",
  "phone": "+254712345678",
  "email": "john@example.com",
  "notificationChannels": {
    "whatsapp": true,
    "sms": true,
    "email": false,
    "inApp": true
  },
  "permissions": {
    "viewOrders": true,
    "acceptOrders": true,
    "markReady": true,
    "markPacked": true,
    "toggleAvailability": true
  }
}
```

#### Get All Workers
```http
GET /api/fast-food/workers
Authorization: Bearer {token}
```

#### Get Workers for Specific FastFood
```http
GET /api/fast-food/:fastFoodId/workers
Authorization: Bearer {token}
```

#### Update Worker
```http
PUT /api/fast-food/workers/:workerId
Authorization: Bearer {token}
Content-Type: application/json

{
  "name": "John Doe Updated",
  "isActive": true
}
```

#### Delete Worker
```http
DELETE /api/fast-food/workers/:workerId
Authorization: Bearer {token}
```

### Worker Dashboard

#### Get Worker Dashboard
```http
GET /api/fast-food/worker/dashboard
Authorization: Bearer {token}
```

#### Get Worker Orders
```http
GET /api/fast-food/worker/orders?fastFoodId=1&status=pending
Authorization: Bearer {token}
```

#### Accept Order
```http
POST /api/fast-food/worker/orders/:orderItemId/accept
Authorization: Bearer {token}
```

#### Mark Order Packed
```http
POST /api/fast-food/worker/orders/:orderItemId/packed
Authorization: Bearer {token}
```

#### Toggle FastFood Availability
```http
PATCH /api/fast-food/worker/:fastFoodId/availability
Authorization: Bearer {token}
Content-Type: application/json

{
  "isAvailable": true
}
```

## Workflow

### Order Flow with Workers

1. **Customer Places Order**
   - Order is created with fastfood items
   - OrderItems created with status = 'pending'

2. **Notifications Sent**
   - All workers assigned to ordered fastfood items receive notifications
   - Seller (kitchen owner) receives notification
   - Customer receives order confirmation

3. **Worker Accepts Order**
   - Worker logs into dashboard
   - Views pending orders
   - Accepts order → status changes to 'accepted'
   - Seller and customer notified

4. **Worker Prepares Order**
   - Worker prepares the food
   - Marks as 'preparing' (optional status)

5. **Worker Packs Order**
   - Worker completes preparation
   - Marks order as 'packed'
   - Seller and customer notified
   - Order ready for delivery

## Frontend Components

### For Sellers

#### FastFoodWorkerManagement Component
Located: `frontend/src/modules/seller/components/FastFoodWorkerManagement.jsx`

Features:
- Add/Edit/Remove workers
- Assign workers to fastfood items
- Configure notification channels
- Set worker permissions
- View worker status

### For Workers

#### WorkerDashboard Component
Located: `frontend/src/modules/fastfood/pages/WorkerDashboard.jsx`

Features:
- View assigned fastfood items
- Toggle item availability
- View orders by status (Pending, Accepted, Packed)
- Accept pending orders
- Mark orders as packed
- View order details

## Integration Points

### 1. Order Creation
When an order with fastfood items is created, integrate the notification system:

```javascript
const { notifyFastFoodWorkersOnNewOrder } = require('../utils/fastfoodWorkerNotifier');

// After order creation
await notifyFastFoodWorkersOnNewOrder(order, orderItems);
```

### 2. Delivery Fee Calculation
When calculating delivery fees for fastfood orders:

```javascript
const { calculateFastFoodDeliveryFee } = require('../utils/fastfoodWorkerNotifier');

const deliveryFee = calculateFastFoodDeliveryFee(fastFood, platformConfig);
```

### 3. Order Status Updates
Update order status based on all items being packed:

```javascript
// Check if all fastfood items in order are packed
const allPacked = await checkAllItemsPacked(orderId);
if (allPacked) {
  await order.update({ status: 'ready_for_pickup' });
}
```

## Setup Instructions

### 1. Run Migration
```bash
cd backend
npx sequelize-cli db:migrate
```

### 2. Update Routes
The worker routes are already integrated in:
`backend/modules/fastfood/routes/index.js`

### 3. Frontend Integration

#### Add Worker Dashboard to Routes
```javascript
// In your router configuration
import WorkerDashboard from '@/modules/fastfood/pages/WorkerDashboard';

{
  path: '/worker/dashboard',
  element: <WorkerDashboard />,
  meta: { requiresAuth: true, role: 'fastfood_worker' }
}
```

#### Add Worker Management to Seller Dashboard
```javascript
// In Seller Dashboard
import FastFoodWorkerManagement from '@/modules/seller/components/FastFoodWorkerManagement';

<FastFoodWorkerManagement />
```

## Permissions & Security

### Worker Permissions
- `viewOrders`: Can view orders for assigned items
- `acceptOrders`: Can accept pending orders
- `markPacked`: Can mark orders as packed
- `toggleAvailability`: Can enable/disable item availability

### Security Considerations
1. Workers can only access orders for their assigned fastfood items
2. Sellers can only manage workers for their own fastfoods
3. All operations require authentication
4. Worker phone numbers are used for account creation (last 6 digits as password)

## Notification Channels

### Configuration
Each worker has customizable notification preferences:

```json
{
  "whatsapp": true,    // WhatsApp notifications
  "sms": true,         // SMS notifications
  "email": false,      // Email notifications
  "inApp": true        // Dashboard notifications
}
```

### Message Templates

**New Order**
```
🔔 New Order Alert!

Order #12345
3x Chicken Burger
Total: KES 1,500

Please login to accept and prepare.
```

**Order Accepted**
```
🎉 Order Accepted!

Your order for Chicken Burger has been accepted and is being prepared.
```

**Order Packed**
```
📦 Order Ready!

Your Chicken Burger is packed and ready for delivery.
```

## Delivery Fee Logic

### Ready to Order Items
- Uses `readyToOrderDeliveryFee` if set
- Falls back to platform default delivery fee
- Set by seller or uses system default

### Prepare on Order Items
- Uses `prepareOnOrderDeliveryFee` (required)
- Must be set by superadmin during approval
- Different for each fastfood item
- Accounts for longer preparation time

### Implementation
```javascript
function getDeliveryFee(fastFood) {
  if (fastFood.preparationType === 'made_to_order') {
    return fastFood.prepareOnOrderDeliveryFee || platformDefault;
  }
  return fastFood.readyToOrderDeliveryFee || platformDefault;
}
```

## Testing Checklist

- [ ] Create worker for fastfood item
- [ ] Worker receives login credentials
- [ ] Worker can log in to dashboard
- [ ] Worker sees assigned fastfood items
- [ ] Place order with worker's fastfood
- [ ] Worker receives notification (all channels)
- [ ] Seller receives notification
- [ ] Worker can accept order
- [ ] Customer receives acceptance notification
- [ ] Worker can mark as packed
- [ ] Customer receives ready notification
- [ ] Worker can toggle item availability
- [ ] Delivery fee correctly calculated based on type
- [ ] Multiple workers can be assigned to different items

## Future Enhancements

1. **Analytics Dashboard**
   - Worker performance metrics
   - Order completion times
   - Customer ratings per worker

2. **Shift Management**
   - Schedule workers for specific times
   - Automatic availability based on shifts

3. **Multi-item Workers**
   - Allow workers to be assigned to multiple items
   - Priority-based order assignment

4. **Mobile App**
   - Dedicated mobile app for workers
   - Push notifications
   - Offline mode support

5. **Training Mode**
   - Shadow mode for new workers
   - Step-by-step guides

## Support

For issues or questions:
- Check the API documentation
- Review the migration files
- Contact system administrator

## Version History

- **v1.0.0** (2026-06-01)
  - Initial release
  - Worker assignment system
  - Individual notifications
  - Worker dashboard
  - Delivery fee differentiation
