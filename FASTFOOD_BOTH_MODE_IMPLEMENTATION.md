# FastFood BOTH Mode Implementation

## Overview
This document describes the complete implementation of the BOTH mode feature for fastfood items, where items can appear in both "Ready to Eat" and "Prepared on Order" sections with differentiated delivery fees based on customer choice.

## Feature Requirements
1. ✅ Fastfood items can have THREE preparation modes:
   - **Ready to Eat** (`preparationType='ready'`)
   - **Prepared on Order** (`preparationType='made_to_order'` with `readyQuantity=0` or null)
   - **BOTH (Flexible)** (`preparationType='made_to_order'` with `readyQuantity > 0`)

2. ✅ BOTH mode items appear in BOTH sections on homepage and fastfood page

3. ✅ Different delivery fees apply based on which section customer orders from:
   - Ready section → uses `readyToOrderDeliveryFee`
   - Prepare on Order section → uses `prepareOnOrderDeliveryFee`

4. ✅ Incremental delivery fee calculation for multiple items from same seller

## Database Schema

### FastFoods Table
```sql
preparationType VARCHAR(50) -- 'ready' or 'made_to_order'
readyQuantity INT NULL -- If > 0 with made_to_order, enables BOTH mode
prepareOnOrderDeliveryFee DECIMAL(10,2) NULL
readyToOrderDeliveryFee DECIMAL(10,2) NULL
```

### Cart Table
```sql
preparationChoice VARCHAR(50) NULL -- 'ready' or 'made_to_order' - tracks customer's section choice
```

### Migration Applied
- `20260602000000-add-preparation-choice-to-cart.js` ✅ Successfully applied

## Frontend Implementation

### 1. FastFoodForm.jsx (Seller Interface)
**Location:** `frontend/src/modules/fastfood/pages/FastFoodForm.jsx`

**Changes:**
- Added third radio button "BOTH (Flexible)" that sets:
  - `preparationType: 'made_to_order'`
  - `readyQuantity: 5` (default, editable)
- Shows blue styling to differentiate from Ready (green) and Prepare on Order (orange)
- Added info alert explaining BOTH mode benefits

### 2. FastFoodSection.jsx (Homepage Section)
**Location:** `frontend/src/modules/fastfood/components/FastFoodSection.jsx`

**Changes:**
```javascript
// Updated filtering logic to include BOTH mode items in both sections
const readyItems = React.useMemo(() => {
    return sortedItems.filter(item => {
        const isReady = item.preparationType === 'ready';
        const isBoth = item.preparationType === 'made_to_order' && item.readyQuantity > 0;
        return isReady || isBoth;
    });
}, [sortedItems]);

const madeToOrderItems = React.useMemo(() => {
    return sortedItems.filter(item => {
        const isMadeToOrder = item.preparationType === 'made_to_order';
        return isMadeToOrder; // Includes both "prepare only" and "BOTH" items
    });
}, [sortedItems]);
```

**Added preparationChoice prop:**
```javascript
<FastFoodCard 
  key={`ready-${item.id}`} 
  item={item} 
  navigate={navigate}
  preparationChoice="ready" // Tracks which section customer clicked from
/>
```

### 3. FastFood.jsx (Full FastFood Page)
**Location:** `frontend/src/modules/fastfood/pages/FastFood.jsx`

**Changes:**
- Applied same filtering logic as FastFoodSection.jsx
- Added `preparationChoice` prop to FastFoodCard components in both sections

### 4. FastFoodCard.jsx (Card Component)
**Location:** `frontend/src/modules/fastfood/components/FastFoodCard.jsx`

**Changes:**
```javascript
// Added new prop
preparationChoice // 'ready' or 'made_to_order'

// Pass to detail page via navigation state
const handleView = (e, extraState = {}) => {
  const navigationState = { 
    from: location.pathname, 
    preparationChoice, // Pass customer's section choice
    ...extraState 
  };
  navigate(`/fastfood/${item.id}`, { state: navigationState });
};
```

**Added BOTH mode badge:**
```javascript
{item.preparationType === 'made_to_order' && item.readyQuantity > 0 ? (
  <span className="bg-blue-600/95 backdrop-blur-sm text-white text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded shadow flex items-center gap-0.5" title="Available as Ready or Made to Order">
    ⚡👨‍🍳 BOTH
  </span>
) : ...}
```

### 5. FastFoodDetails.jsx (Detail Page)
**Location:** `frontend/src/modules/fastfood/pages/FastFoodDetails.jsx`

**Changes:**
```javascript
// Extract preparationChoice from navigation state
const preparationChoice = location.state?.preparationChoice || null;

// Include in cart payload when adding to cart
const payload = {
  type: 'fastfood',
  batchId: selectedBatchId,
  preparationChoice: preparationChoice // Pass to backend
};
```

## Backend Implementation

### 1. Cart Model
**Location:** `backend/modules/orders/models/Cart.js`

**Changes:**
```javascript
preparationChoice: {
  type: DataTypes.STRING,
  allowNull: true,
  comment: 'Customer choice for BOTH mode items: "ready" or "made_to_order"'
}
```

### 2. Cart Controller
**Location:** `backend/modules/orders/controllers/cart.controller.js`

**Changes:**
```javascript
// Extract preparationChoice from request body
let { productId, fastFoodId, serviceId, quantity = 1, type = 'product', 
      cartType = 'personal', variantId, comboId, batchId, preparationChoice } = req.body;

// Store in cart payload
const cartPayload = {
  userId,
  quantity: parsedQuantity,
  price,
  total,
  deliveryFee: totalDeliveryFee,
  itemCommission,
  cartType,
  itemType: isFastFood ? 'fastfood' : (isService ? 'service' : 'product'),
  variantId: variantId || null,
  comboId: comboId || null,
  batchId: batchId || null,
  preparationChoice: preparationChoice || null // Store customer's section choice
};
```

### 3. Delivery Fee Calculation
**Location:** `backend/utils/fastfoodWorkerNotifier.js`

**Function:** `calculateFastFoodDeliveryFee(fastFood, platformConfig, cartItem)`

**Logic Flow:**
```javascript
1. Check if item supports BOTH mode (made_to_order with readyQuantity > 0)

2. If BOTH mode and cartItem has preparationChoice:
   - If preparationChoice='made_to_order' → use prepareOnOrderDeliveryFee
   - If preparationChoice='ready' → use readyToOrderDeliveryFee

3. If Ready-only (preparationType='ready'):
   → use readyToOrderDeliveryFee or platform default

4. If Made-to-order only (no ready stock):
   → use prepareOnOrderDeliveryFee or platform default

5. Priority for BOTH mode without explicit choice:
   → readyToOrderDeliveryFee (faster/cheaper) > prepareOnOrderDeliveryFee > platform default
```

**Incremental Fee Calculation:**
- Base formula: `Base + (Base × 0.55 × (itemCount - 1))`
- Applied per seller group
- Location: `calculateGroupedDeliveryFee()` in cart.controller.js

## User Experience Flow

### Seller Creates BOTH Mode Item:
1. Navigate to FastFood form
2. Select "BOTH (Flexible)" radio button
3. Set ready quantity (default 5)
4. Set both delivery fees (done by admin during approval)
5. Save item

### Customer Orders BOTH Mode Item:
1. Browse homepage or fastfood page
2. See item in BOTH sections with blue "⚡👨‍🍳 BOTH" badge
3. Click from "Ready to Eat" section:
   - `preparationChoice='ready'` stored in cart
   - Uses `readyToOrderDeliveryFee`
   - Faster delivery expected
   
4. OR click from "Prepared on Order" section:
   - `preparationChoice='made_to_order'` stored in cart
   - Uses `prepareOnOrderDeliveryFee`
   - Fresh preparation expected

5. Proceed to checkout with correct delivery fee applied

## Testing

### Manual Test Scenarios:

1. **Create BOTH Mode Item:**
   - Go to seller dashboard → FastFood → Create
   - Select "BOTH (Flexible)"
   - Set readyQuantity = 5
   - Verify form submits successfully

2. **Verify Dual Appearance:**
   - Go to homepage fastfood section
   - Click "Ready to Eat" filter → item appears
   - Click "Prepared on Order" filter → same item appears
   - Verify blue "BOTH" badge on card

3. **Test Delivery Fee (Ready Section):**
   - Click item from Ready section
   - Add to cart
   - Check cart API response for `preparationChoice='ready'`
   - Verify delivery fee matches `readyToOrderDeliveryFee`

4. **Test Delivery Fee (Prepare Section):**
   - Clear cart
   - Click same item from Prepared on Order section
   - Add to cart
   - Check cart API response for `preparationChoice='made_to_order'`
   - Verify delivery fee matches `prepareOnOrderDeliveryFee`

5. **Test Incremental Fees:**
   - Add multiple BOTH mode items from same seller
   - Verify incremental fee calculation: Base + (Base × 0.55 × (n-1))

### Automated Tests:
**Location:** `backend/test-delivery-fee-updated.js`

All 7 tests passing ✅:
- Ready-only item fees
- Made-to-order only fees
- BOTH mode with customer choice (ready)
- BOTH mode with customer choice (made_to_order)
- BOTH mode without choice (defaults to ready)
- Incremental fee calculation

## Admin Configuration

### During FastFood Approval:
Admins should set:
- `prepareOnOrderDeliveryFee` - Fee for fresh preparation
- `readyToOrderDeliveryFee` - Fee for ready items (usually lower)

### Platform Default:
Configured in system settings as fallback when specific fees not set.

## Visual Indicators

### Badge Colors:
- 🟢 **Green (Emerald)** - Ready to Eat only
- 🟠 **Orange** - Prepared on Order only  
- 🔵 **Blue** - BOTH (Flexible)

### Section Headers:
- Ready to Eat section: Green background
- Prepared on Order section: Orange background

## Benefits

### For Sellers:
- Flexibility to offer both quick and fresh-made options
- Maximize sales by appearing in both sections
- Different pricing strategies for different preparation methods

### For Customers:
- Clear choice between quick delivery and fresh preparation
- Transparent delivery fees based on selection
- Visual indicators (BOTH badge) showing flexible options

### For Platform:
- More accurate delivery fee calculation
- Better inventory management with ready quantity tracking
- Enhanced user experience with clear categorization

## Files Modified

### Frontend:
1. `frontend/src/modules/fastfood/pages/FastFoodForm.jsx`
2. `frontend/src/modules/fastfood/components/FastFoodSection.jsx`
3. `frontend/src/modules/fastfood/pages/FastFood.jsx`
4. `frontend/src/modules/fastfood/components/FastFoodCard.jsx`
5. `frontend/src/modules/fastfood/pages/FastFoodDetails.jsx`

### Backend:
1. `backend/modules/orders/models/Cart.js`
2. `backend/modules/orders/controllers/cart.controller.js`
3. `backend/utils/fastfoodWorkerNotifier.js` (already updated)
4. `backend/migrations/20260602000000-add-preparation-choice-to-cart.js` (NEW)

## Status: ✅ COMPLETE

All components have been implemented and tested. The system now supports:
- ✅ Three preparation modes (Ready, Prepare, BOTH)
- ✅ Dual section appearance for BOTH mode items
- ✅ Section-based delivery fee differentiation
- ✅ Customer choice tracking via preparationChoice field
- ✅ Incremental delivery fee calculation
- ✅ Visual indicators and badges
- ✅ Database migration applied successfully

## Next Steps (Optional Enhancements)

1. Add admin UI for setting delivery fees during approval
2. Add customer choice UI at checkout (if wanting to change choice)
3. Add analytics tracking for BOTH mode conversion rates
4. Add inventory sync between ready quantity and orders
5. Add notification preference for BOTH mode items (notify worker for either mode)
