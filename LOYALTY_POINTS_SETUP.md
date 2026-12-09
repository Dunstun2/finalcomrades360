# Loyalty Points System - Setup Checklist

## ✅ What's Been Created

- ✅ Backend Models (LoyaltyPointsLedger, LoyaltyPointsConfig)
- ✅ Loyalty Service with all business logic
- ✅ API Controllers and routes
- ✅ Database migration
- ✅ Admin dashboard component
- ✅ Customer loyalty points page
- ✅ Order integration helpers

## 🚀 Integration Checklist

### Backend Integration

- [ ] **1. Register loyalty routes in server.js**
  
  ```javascript
  // In backend/server.js, after other route registrations:
  const loyaltyRoutes = require('./modules/loyalty/routes/index');
  app.use('/api/loyalty', loyaltyRoutes);
  ```

- [ ] **2. Run database migration**
  
  ```bash
  npm run migrate
  # or
  npx sequelize-cli db:migrate --env production
  ```

- [ ] **3. Initialize loyalty config (one-time)**
  
  ```javascript
  // In backend/server.js, in app.listen callback:
  const loyaltyService = require('./modules/loyalty/services/LoyaltyPointsService');
  
  app.listen(PORT, async () => {
    console.log(`Server running on port ${PORT}`);
    try {
      await loyaltyService.initializeConfig();
      console.log('✅ Loyalty Points initialized');
    } catch (err) {
      console.error('Error initializing loyalty config:', err);
    }
  });
  ```

- [ ] **4. Integrate with order delivery (award points)**
  
  File: `backend/modules/orders/controllers/controller.js`
  
  In `updateOrderStatus` function, after order status is updated to 'delivered':
  
  ```javascript
  if (newStatus === 'delivered' && order.userId) {
    const { awardPointsOnOrderDelivery } = require('../../loyalty/helpers/orderIntegration');
    const pointsResult = await awardPointsOnOrderDelivery(order, t);
    if (pointsResult.success) {
      console.log(`✅ Awarded ${pointsResult.pointsAwarded} points to User #${order.userId}`);
    }
  }
  ```

- [ ] **5. Integrate with order cancellation (refund points)**
  
  File: `backend/modules/orders/controllers/controller.js`
  
  In `cancelOrder` function:
  
  ```javascript
  if (order.userId) {
    const { refundPointsOnOrderCancellation } = require('../../loyalty/helpers/orderIntegration');
    const refundResult = await refundPointsOnOrderCancellation(order, t);
    if (refundResult.success) {
      console.log(`✅ Refunded ${refundResult.pointsRefunded} points to User #${order.userId}`);
    }
  }
  ```

### Frontend Integration

- [ ] **6. Add customer route**
  
  File: `frontend/src/App.jsx` or your main router
  
  ```jsx
  import MyLoyaltyPoints from './modules/users/pages/MyLoyaltyPoints';
  
  // Add to routes:
  <Route path="/loyalty-points" element={<MyLoyaltyPoints />} />
  ```

- [ ] **7. Add admin route**
  
  File: `frontend/src/App.jsx` or admin router
  
  ```jsx
  import LoyaltyPointsAdmin from './modules/admin/pages/LoyaltyPointsAdmin';
  
  // Add to admin routes:
  <Route path="/admin/loyalty" element={<LoyaltyPointsAdmin />} />
  ```

- [ ] **8. Add navigation links**
  
  **Customer navbar** - Add link to `/loyalty-points`:
  ```jsx
  <NavLink to="/loyalty-points" className="flex items-center gap-2">
    <Gift size={18} /> My Loyalty Points
  </NavLink>
  ```
  
  **Admin sidebar** - Add link to `/admin/loyalty`:
  ```jsx
  <SidebarLink to="/admin/loyalty" icon={<Gift size={18} />}>
    Loyalty Points
  </SidebarLink>
  ```

- [ ] **9. (Optional) Add redemption to checkout**
  
  See implementation guide for checkout integration code

## 📋 Verification Steps

After completing the above:

### 1. Backend Verification
```bash
# Check models are registered
grep -n "LoyaltyPointsLedger\|LoyaltyPointsConfig" backend/database/models.registry.js

# Check routes are registered
grep -n "loyalty" backend/server.js

# Check migration file exists
ls -la backend/migrations/ | grep loyalty
```

### 2. Frontend Verification
```bash
# Check components exist
ls -la frontend/src/modules/admin/pages/LoyaltyPointsAdmin.jsx
ls -la frontend/src/modules/users/pages/MyLoyaltyPoints.jsx
```

### 3. Test API Endpoints
```bash
# Get user summary (requires auth)
curl -H "Authorization: Bearer YOUR_TOKEN" \
  https://your-domain/api/loyalty/my-summary

# Get admin analytics (requires admin auth)
curl -H "Authorization: Bearer ADMIN_TOKEN" \
  https://your-domain/api/admin/loyalty/analytics
```

## 🔧 Configuration

After deployment, configure loyalty rates:

1. Go to Admin Dashboard → Loyalty Points
2. Click "Config" tab
3. Modify rates as needed:
   - **points_per_shilling**: How many points per KES (default 0.1)
   - **subscription_multiplier**: Bonus for subscribers (default 2.0)
   - **redemption_rate**: Points to KES conversion (default 100 pts = 100 KES)
   - **max_points_per_order**: Cap per purchase (default 5000)
   - **max_points_redemption_per_order**: Max discount value (default 10000 KES)

## 📊 Testing Workflow

### 1. Test Earning Points
```
1. Create test order and mark as delivered
2. Check GET /api/loyalty/my-summary
3. Verify points increased
4. Check ledger has 'order_purchase' transaction
```

### 2. Test Redemption
```
1. Go to customer's loyalty page
2. Enter some points in redemption preview
3. Verify discount calculation is correct
4. Check it doesn't exceed max redemption
```

### 3. Test Admin Functions
```
1. Go to /admin/loyalty
2. Use "Award Bonus Points" form
3. Verify points increased for user
4. Check ledger shows admin transaction
5. Test configuration updates
```

### 4. Test Subscription Multiplier
```
1. Give test user active subscription with 'double_points' benefit
2. Create order and mark as delivered
3. Verify points awarded = base × 2
4. Check ledger shows multiplier was applied
```

## 🆘 Troubleshooting

### Points not showing?
- Verify models.registry.js has LoyaltyPointsLedger and LoyaltyPointsConfig exports
- Check migration ran successfully: `SELECT * FROM LoyaltyPointsConfig LIMIT 1;`

### API returns 404?
- Check loyalty routes are registered in server.js
- Verify route syntax: `/api/loyalty/...` not `/loyalty/...`

### Points not earned on delivery?
- Check integration code is in `updateOrderStatus`
- Verify order has valid userId (not null)
- Check database for ledger entry

### Subscription multiplier not working?
- Verify subscription is active
- Check plan has 'double_points' feature
- Subscription must be verified at earning time

## 📞 Support

For issues:
1. Check error logs: `grep -i loyalty backend.log`
2. Verify database tables exist: `SHOW TABLES LIKE 'LoyaltyPoints%';`
3. Test API directly: `GET /api/loyalty/my-summary`
4. Review implementation guide for detailed API docs

## ✨ Next Steps (Optional Enhancements)

1. **Gamification**: Add badges, levels, milestones
2. **Referrals**: Double points for referred purchases
3. **Seasonal**: Limited-time bonus point events
4. **Tiered benefits**: VIP status at certain point thresholds
5. **Email notifications**: Send weekly point summaries
6. **Analytics**: Dashboard showing loyalty metrics over time

---

**Setup Time**: ~30 minutes
**Complexity**: Medium
**Dependencies**: Sequelize, Node.js, React

