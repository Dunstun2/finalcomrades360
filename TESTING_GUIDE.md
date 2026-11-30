# FastFood Worker System - Testing Guide

## Phase 1: Backend API Testing (Use Postman/Thunder Client)

### Prerequisites
1. Start your backend server
2. Have a seller account token ready
3. Have at least one fastfood item created

### Test 1: Verify Migration Success
```bash
# Check database tables exist
cd backend
npx sequelize-cli db:migrate:status

# Should show: "up 20260601000000-add-fastfood-worker-system.js"
```

### Test 2: Create a Worker (Seller)

**Endpoint:** `POST http://localhost:5000/api/fast-food/workers`

**Headers:**
```
Authorization: Bearer YOUR_SELLER_TOKEN
Content-Type: application/json
```

**Body:**
```json
{
  "fastFoodId": 1,
  "name": "Test Worker",
  "phone": "+254712345678",
  "email": "testworker@example.com",
  "notificationChannels": {
    "whatsapp": true,
    "sms": true,
    "email": false,
    "inApp": true
  },
  "permissions": {
    "viewOrders": true,
    "acceptOrders": true,
    "markPacked": true,
    "toggleAvailability": true
  }
}
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Worker created successfully",
  "data": {
    "id": 1,
    "userId": 5,
    "sellerId": 3,
    "fastFoodId": 1,
    "name": "Test Worker",
    "phone": "+254712345678",
    "email": "testworker@example.com",
    "isActive": true,
    "user": { ... },
    "fastFood": { ... }
  }
}
```

### Test 3: Get All Workers (Seller)

**Endpoint:** `GET http://localhost:5000/api/fast-food/workers`

**Headers:**
```
Authorization: Bearer YOUR_SELLER_TOKEN
```

**Expected Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Test Worker",
      "phone": "+254712345678",
      "fastFood": {
        "id": 1,
        "name": "Chicken Burger"
      },
      "user": { ... }
    }
  ]
}
```

### Test 4: Worker Login

**Endpoint:** `POST http://localhost:5000/api/auth/login`

**Body:**
```json
{
  "phone": "+254712345678",
  "password": "345678"
}
```
*Note: Default password is last 6 digits of phone number*

**Expected Response:**
```json
{
  "success": true,
  "token": "WORKER_TOKEN_HERE",
  "user": {
    "id": 5,
    "name": "Test Worker",
    "phone": "+254712345678",
    "role": "fastfood_worker"
  }
}
```

### Test 5: Worker Dashboard

**Endpoint:** `GET http://localhost:5000/api/fast-food/worker/dashboard`

**Headers:**
```
Authorization: Bearer WORKER_TOKEN
```

**Expected Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "fastFoodId": 1,
      "fastFood": {
        "id": 1,
        "name": "Chicken Burger",
        "mainImage": "/uploads/burger.jpg",
        "preparationType": "made_to_order"
      },
      "seller": {
        "id": 3,
        "name": "Kitchen Owner",
        "phone": "+254711111111"
      }
    }
  ]
}
```

### Test 6: Get Worker Orders

**Endpoint:** `GET http://localhost:5000/api/fast-food/worker/orders?status=pending`

**Headers:**
```
Authorization: Bearer WORKER_TOKEN
```

**Expected Response:**
```json
{
  "success": true,
  "data": []
}
```
*Initially empty - will have data after creating an order*

### Test 7: Check Delivery Fee Fields

**Endpoint:** `GET http://localhost:5000/api/fast-food/:id`

**Response should include:**
```json
{
  "prepareOnOrderDeliveryFee": 150,
  "readyToOrderDeliveryFee": 100
}
```

---

## Phase 2: Database Verification

### Check Tables Created

```bash
# SQLite
cd backend
sqlite3 database.sqlite

# Run these queries:
.tables
# Should show: FastFoodWorkers

.schema FastFoodWorkers
# Should show table structure

# Check if columns added to FastFoods
PRAGMA table_info(FastFoods);
# Should show: prepareOnOrderDeliveryFee, readyToOrderDeliveryFee

# Check if columns added to OrderItem
PRAGMA table_info(OrderItem);
# Should show: workerAcceptedAt, workerAcceptedBy, workerPackedAt, workerPackedBy, orderItemStatus

.quit
```

---

## Phase 3: Frontend Testing

### Test 1: Seller Worker Management

1. **Login as Seller**
2. **Navigate to Seller Dashboard**
3. **Check if Worker Management is accessible**
4. **Try adding the component manually for now:**

Open your seller dashboard and add:
```jsx
import FastFoodWorkerManagement from '../components/FastFoodWorkerManagement';

// In your render/return
<FastFoodWorkerManagement />
```

### Test 2: Worker Dashboard Access

1. **Create a route for worker dashboard:**
```jsx
// In your routes file
import WorkerDashboard from '@/modules/fastfood/pages/WorkerDashboard';

{
  path: '/worker/dashboard',
  element: <WorkerDashboard />
}
```

2. **Login as worker** (phone: +254712345678, password: 345678)
3. **Navigate to** `/worker/dashboard`
4. **Verify you see:**
   - Assigned fastfood items
   - Availability toggle
   - Orders tabs (Pending, Accepted, Packed)

---

## Phase 4: Full Workflow Testing

### End-to-End Test

1. **Setup (as Admin/Seller):**
   - Create a fastfood item
   - Set `preparationType` to `made_to_order`
   - Set `prepareOnOrderDeliveryFee` to 150
   - Create a worker for this fastfood

2. **Place Order (as Customer):**
   - Add the fastfood item to cart
   - Complete checkout
   - Note the order number

3. **Check Notifications:**
   - Worker should receive notification (in-app)
   - Seller should receive notification
   - Check console logs for notification attempts

4. **Worker Actions:**
   - Login as worker
   - View order in "Pending" tab
   - Click "Accept" button
   - Verify order moves to "Accepted" tab
   - Click "Mark Packed"
   - Verify order moves to "Packed" tab

5. **Verify Database:**
```sql
SELECT * FROM FastFoodWorkers;
SELECT * FROM OrderItem WHERE orderItemStatus IS NOT NULL;
```

---

## Quick API Test Script

Create a file `test-worker-api.js`:

```javascript
const axios = require('axios');

const BASE_URL = 'http://localhost:5000/api';
let sellerToken = 'YOUR_SELLER_TOKEN';
let workerToken = '';

async function testWorkerSystem() {
  try {
    console.log('1. Creating worker...');
    const createResponse = await axios.post(
      `${BASE_URL}/fast-food/workers`,
      {
        fastFoodId: 1,
        name: 'Test Worker',
        phone: '+254712345678',
        email: 'test@example.com',
        notificationChannels: {
          whatsapp: true,
          sms: true,
          inApp: true
        }
      },
      {
        headers: { Authorization: `Bearer ${sellerToken}` }
      }
    );
    console.log('✅ Worker created:', createResponse.data);

    console.log('\n2. Getting all workers...');
    const workersResponse = await axios.get(
      `${BASE_URL}/fast-food/workers`,
      {
        headers: { Authorization: `Bearer ${sellerToken}` }
      }
    );
    console.log('✅ Workers:', workersResponse.data);

    console.log('\n3. Worker login...');
    const loginResponse = await axios.post(
      `${BASE_URL}/auth/login`,
      {
        phone: '+254712345678',
        password: '345678'
      }
    );
    workerToken = loginResponse.data.token;
    console.log('✅ Worker logged in');

    console.log('\n4. Worker dashboard...');
    const dashboardResponse = await axios.get(
      `${BASE_URL}/fast-food/worker/dashboard`,
      {
        headers: { Authorization: `Bearer ${workerToken}` }
      }
    );
    console.log('✅ Dashboard data:', dashboardResponse.data);

    console.log('\n5. Worker orders...');
    const ordersResponse = await axios.get(
      `${BASE_URL}/fast-food/worker/orders`,
      {
        headers: { Authorization: `Bearer ${workerToken}` }
      }
    );
    console.log('✅ Orders:', ordersResponse.data);

    console.log('\n✅ All tests passed!');
  } catch (error) {
    console.error('❌ Test failed:', error.response?.data || error.message);
  }
}

testWorkerSystem();
```

Run:
```bash
node test-worker-api.js
```

---

## Verification Checklist

### Backend
- [ ] Migration ran successfully
- [ ] FastFoodWorkers table exists
- [ ] New columns in FastFoods table
- [ ] New columns in OrderItem table
- [ ] Can create worker via API
- [ ] Can list workers via API
- [ ] Worker can login
- [ ] Worker can access dashboard API
- [ ] Worker can view orders API

### Frontend
- [ ] FastFoodWorkerManagement component renders
- [ ] Can add worker from UI
- [ ] Can edit worker from UI
- [ ] Can delete worker from UI
- [ ] WorkerDashboard component renders
- [ ] Worker can see assigned items
- [ ] Worker can toggle availability
- [ ] Worker can accept orders
- [ ] Worker can mark as packed

### Integration
- [ ] Order creation triggers worker notification
- [ ] Delivery fee calculated correctly for made_to_order
- [ ] Delivery fee calculated correctly for ready_to_order
- [ ] Worker acceptance updates order status
- [ ] Packing updates order status
- [ ] Seller receives notifications
- [ ] Customer receives notifications

### Database
- [ ] Worker records created correctly
- [ ] OrderItem status updates correctly
- [ ] Worker acceptance timestamps recorded
- [ ] Worker packing timestamps recorded
- [ ] Delivery fees stored correctly

---

## Common Issues & Solutions

### Issue: "Table FastFoodWorkers doesn't exist"
**Solution:** Run migration again
```bash
cd backend
npx sequelize-cli db:migrate
```

### Issue: "Cannot create worker - FastFood not found"
**Solution:** Ensure you're using a valid fastFoodId that belongs to the logged-in seller

### Issue: "Worker cannot login"
**Solution:** Default password is last 6 digits of phone number (e.g., +254712345678 → password: 345678)

### Issue: "Notification not sent"
**Solution:** Check that notification services are configured. Worker notification is non-blocking, so order will still be created.

### Issue: "Delivery fee not calculating"
**Solution:** Ensure prepareOnOrderDeliveryFee is set for made_to_order items

### Issue: "Worker can't see orders"
**Solution:** 
1. Ensure worker is assigned to the fastfood item
2. Ensure orders contain items with that fastFoodId
3. Check orderItemStatus is set to 'pending'

---

## Next Steps After Testing

1. ✅ Confirm all backend APIs work
2. ✅ Integrate notification call in order creation
3. ✅ Add delivery fee calculation in checkout
4. ✅ Add frontend routes
5. ✅ Test full workflow
6. ✅ Deploy to production

---

## Support

If you encounter issues:
1. Check backend logs
2. Check browser console
3. Verify tokens are valid
4. Check database records
5. Review migration status

**Documentation:** See `FASTFOOD_WORKER_SYSTEM.md` for full details
