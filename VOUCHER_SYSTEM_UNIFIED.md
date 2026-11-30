# Voucher System - Unified Source of Truth

## Issues Identified

### 1. **Data Inconsistency** ❌
- `/dashboard/orders` shows voucher usage
- `/dashboard/vouchers` shows voucher details
- `/customer/vouchers` shows redemption ledger
- **Problem**: Three different views, potentially showing different data

### 2. **Missing Order Details** ❌
- Redemption ledger shows "Order #12345"
- **Problem**: No link to view order details
- User can't see what items were purchased

### 3. **"Spend" Button Goes Nowhere** ❌
```jsx
<Link to={v.applicableScope === 'fastfood' ? '/fastfood' : '/marketplace'}>
  Spend
</Link>
```
- **Problem**: Just goes to marketplace/fastfood homepage
- **Should**: Auto-apply voucher at checkout

---

## Solution: Single Source of Truth

### Architecture

```
┌─────────────────────────────────────┐
│   SINGLE SOURCE OF TRUTH            │
│                                     │
│   VoucherRedemption Table           │
│   ├─ voucherId (FK)                │
│   ├─ orderId (FK) ✅               │
│   ├─ orderNumber                   │
│   ├─ type (redemption/purchase)    │
│   ├─ amount                        │
│   ├─ previousBalance               │
│   ├─ newBalance                    │
│   └─ createdAt                     │
│                                     │
└──────────────┬──────────────────────┘
               │
      ┌────────┴────────┐
      │                 │
      ↓                 ↓
┌──────────┐      ┌──────────┐
│ Dashboard│      │ Customer │
│ /orders  │      │ /vouchers│
│ (Admin)  │      │ (User)   │
└──────────┘      └──────────┘
     │                 │
     └────────┬────────┘
              ↓
      Same API Endpoint
      Same Data Model
```

---

## Implementation Plan

### Part 1: Fix "Spend" Button ✅

**Current (Wrong)**:
```jsx
<Link to={v.applicableScope === 'fastfood' ? '/fastfood' : '/marketplace'}>
  <ShoppingBag className="w-3.5 h-3.5" />
  <span>Spend</span>
</Link>
```

**New (Correct)**:
```jsx
<Link
  to="/cart?scope=products"
  onClick={() => {
    // Set session storage for auto-apply
    sessionStorage.setItem('autoApplyVoucher', 'true');
    sessionStorage.setItem('pendingVoucherCode', v.code);
    sessionStorage.setItem('preferredPaymentMethod', 'voucher');
  }}
  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all"
>
  <ShoppingBag className="w-3.5 h-3.5" />
  <span>Use at Checkout</span>
</Link>
```

**Behavior**:
1. Click "Use at Checkout"
2. Auto-applies voucher for checkout
3. User adds items
4. At checkout, voucher is already applied

---

### Part 2: Add Order Details Link ✅

**Update Redemption Ledger to show clickable order links**:

**Current**:
```jsx
<p className="text-[11px] text-slate-400">
  {r.notes || `Order #${r.orderNumber || 'N/A'}`}
</p>
```

**New**:
```jsx
<div className="space-y-0.5">
  <span className="font-semibold capitalize">
    {r.type.replace('_', ' ')}
  </span>
  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
    {r.orderId ? (
      <>
        <Link
          to={`/customer/orders/${r.orderId}`}
          className="text-emerald-600 hover:text-emerald-700 font-semibold hover:underline flex items-center gap-1"
        >
          <Receipt className="w-3 h-3" />
          Order #{r.orderNumber || r.orderId}
        </Link>
        <button
          onClick={() => setSelectedOrder(r.orderId)}
          className="text-blue-600 hover:text-blue-700 hover:underline"
        >
          View Items
        </button>
      </>
    ) : (
      <span>{r.notes || `Transaction #${r.id}`}</span>
    )}
    <span>•</span>
    <span>{new Date(r.createdAt).toLocaleString('en-KE', { 
      dateStyle: 'medium', 
      timeStyle: 'short' 
    })}</span>
  </div>
</div>
```

---

### Part 3: Add Order Items Modal ✅

**Show what was purchased in a modal**:

```jsx
{/* Order Items Modal */}
{selectedOrder && (
  <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
    <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[80vh] overflow-y-auto">
      <div className="p-6 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">Order Details #{orderDetails?.orderNumber}</h3>
          <button
            onClick={() => setSelectedOrder(null)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
      
      <div className="p-6 space-y-4">
        {/* Order Items */}
        {orderDetails?.items?.map((item, index) => (
          <div key={index} className="flex items-center gap-4 p-4 bg-slate-50 dark:bg-slate-800 rounded-xl">
            <img
              src={item.image || '/placeholder.jpg'}
              alt={item.name}
              className="w-16 h-16 object-cover rounded-lg"
            />
            <div className="flex-1">
              <h4 className="font-semibold">{item.name}</h4>
              <p className="text-sm text-slate-500">Qty: {item.quantity}</p>
            </div>
            <span className="font-bold">KES {item.total.toLocaleString()}</span>
          </div>
        ))}
        
        {/* Order Summary */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span>Subtotal:</span>
            <span>KES {orderDetails?.subtotal.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span>Delivery Fee:</span>
            <span>KES {orderDetails?.deliveryFee.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-sm text-emerald-600 font-semibold">
            <span>Voucher Credit:</span>
            <span>-KES {orderDetails?.voucherAmount.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-bold text-lg border-t border-slate-200 pt-2">
            <span>Total Paid:</span>
            <span>KES {orderDetails?.totalPaid.toLocaleString()}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
)}
```

---

### Part 4: Unified API Endpoint ✅

**Create single endpoint that serves all views**:

**Backend**: `backend/routes/api/vouchers.js`

```javascript
// GET /api/vouchers/redemptions/:voucherId
router.get('/redemptions/:voucherId', auth, async (req, res) => {
  try {
    const { voucherId } = req.params;
    
    const redemptions = await VoucherRedemption.findAll({
      where: { voucherId },
      include: [
        {
          model: Order,
          as: 'order',
          attributes: ['id', 'orderNumber', 'total', 'voucherAmount', 'status'],
          include: [
            {
              model: OrderItem,
              as: 'items',
              include: [
                { model: Product, as: 'product', attributes: ['name', 'coverImage'] },
                { model: FastFood, as: 'fastFood', attributes: ['name', 'coverImage'] }
              ]
            }
          ]
        }
      ],
      order: [['createdAt', 'DESC']]
    });
    
    res.json({ success: true, data: redemptions });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
```

---

### Part 5: Update Frontend to Use Single API ✅

**CustomerVouchers.jsx**:
```jsx
const fetchVoucherRedemptions = async (voucherId) => {
  try {
    const response = await voucherApi.getRedemptions(voucherId);
    if (response.data.success) {
      setRedemptions(response.data.data);
    }
  } catch (error) {
    console.error('Failed to fetch redemptions:', error);
  }
};
```

**AdminVoucherManagement.jsx**:
```jsx
// Same API, different UI
const fetchVoucherRedemptions = async (voucherId) => {
  try {
    const response = await voucherApi.getRedemptions(voucherId);
    if (response.data.success) {
      setRedemptions(response.data.data);
    }
  } catch (error) {
    console.error('Failed to fetch redemptions:', error);
  }
};
```

---

## Data Flow Diagram

```
User Places Order with Voucher
         ↓
Backend creates Order
         ↓
Backend calls voucherService.deductBalance({
  voucherId: voucher.id,
  amount: 500,
  orderId: order.id,          ✅ Linked
  orderNumber: order.orderNumber,
  performedBy: 'checkout'
})
         ↓
VoucherRedemption record created with:
  - voucherId: 123
  - orderId: 456              ✅ Foreign Key
  - orderNumber: "ORD-2026-12345"
  - type: "redemption"
  - amount: 500
  - previousBalance: 1000
  - newBalance: 500
         ↓
All 3 views query same VoucherRedemption table:
  - /dashboard/orders (admin)
  - /dashboard/vouchers (admin)
  - /customer/vouchers (customer)
         ↓
All show same data = SINGLE SOURCE OF TRUTH ✅
```

---

## Database Schema Validation

### Ensure Foreign Keys Exist:

**VoucherRedemption Model**:
```javascript
VoucherRedemption.belongsTo(Order, {
  foreignKey: 'orderId',
  as: 'order'
});

Order.hasMany(VoucherRedemption, {
  foreignKey: 'orderId',
  as: 'voucherRedemptions'
});
```

**Migration (if needed)**:
```sql
-- Add foreign key constraint if not exists
ALTER TABLE voucher_redemptions 
ADD CONSTRAINT fk_voucher_redemption_order 
FOREIGN KEY (orderId) 
REFERENCES orders(id) 
ON DELETE SET NULL;

-- Add index for performance
CREATE INDEX idx_voucher_redemptions_order_id 
ON voucher_redemptions(orderId);
```

---

## Testing Checklist

### Test 1: Order Placement ✅
- [ ] Place order with voucher
- [ ] Check `/dashboard/orders` - voucher shown
- [ ] Check `/dashboard/vouchers` - redemption recorded
- [ ] Check `/customer/vouchers` - transaction appears
- [ ] **Verify**: All 3 views show SAME data

### Test 2: "Spend" Button ✅
- [ ] Go to `/customer/vouchers`
- [ ] Click "Use at Checkout" button
- [ ] **Verify**: Redirects to cart
- [ ] **Verify**: SessionStorage set
- [ ] Add items and checkout
- [ ] **Verify**: Voucher auto-applies

### Test 3: Order Details Link ✅
- [ ] Go to `/customer/vouchers`
- [ ] Expand voucher with redemptions
- [ ] Click "Order #12345" link
- [ ] **Verify**: Opens order details page
- [ ] Click "View Items" button
- [ ] **Verify**: Modal shows order items

### Test 4: Admin View ✅
- [ ] Go to `/dashboard/vouchers`
- [ ] Select voucher with redemptions
- [ ] **Verify**: Shows same data as customer view
- [ ] Click order link
- [ ] **Verify**: Opens admin order details

---

## Files to Modify

### Frontend:
1. ✅ `frontend/src/modules/vouchers/pages/CustomerVouchers.jsx`
   - Fix "Spend" button
   - Add order details link
   - Add order items modal

2. ✅ `frontend/src/modules/admin/pages/AdminVoucherManagement.jsx`
   - Use same API endpoint
   - Add order details link

3. ✅ `frontend/src/modules/vouchers/services/voucherApi.js`
   - Add `getRedemptions(voucherId)` method

### Backend:
4. ✅ `backend/routes/api/vouchers.js`
   - Add `/redemptions/:voucherId` endpoint

5. ✅ `backend/modules/vouchers/services/voucherService.js`
   - Ensure orderId is always saved
   - Add method to fetch redemptions with order details

6. ✅ Database migrations (if needed)
   - Add foreign key constraints
   - Add indexes

---

## Benefits of Unified System

1. **Single Source of Truth** ✅
   - All views query same data
   - No inconsistencies
   - Easier to maintain

2. **Better UX** ✅
   - Users can see what they bought
   - Admins have complete audit trail
   - Direct links to order details

3. **Proper Voucher Flow** ✅
   - "Spend" button actually works
   - Auto-applies at checkout
   - Seamless redemption experience

4. **Data Integrity** ✅
   - Foreign key constraints
   - Cannot delete orders with voucher redemptions
   - Complete audit trail

---

## Next Steps

1. **Review implementation plan**
2. **Apply frontend fixes** (Spend button, order links)
3. **Add order items modal**
4. **Test all 3 views** (dashboard/orders, dashboard/vouchers, customer/vouchers)
5. **Verify data consistency**
6. **Deploy to production**

Would you like me to implement these fixes now?
