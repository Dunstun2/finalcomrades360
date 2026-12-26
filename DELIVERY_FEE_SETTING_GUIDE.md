# FastFood Delivery Fee Setting Guide

## 📍 Where & When Delivery Fees Are Set

### Current Implementation Status

| Fee Field | Database | Backend Model | Frontend Form | Status |
|-----------|----------|---------------|---------------|--------|
| `deliveryFee` | ✅ Exists | ✅ Defined | ✅ Visible | Legacy field |
| `prepareOnOrderDeliveryFee` | ✅ Exists | ✅ Defined | ❌ **MISSING** | **Needs UI** |
| `readyToOrderDeliveryFee` | ✅ Exists | ✅ Defined | ❌ **MISSING** | **Needs UI** |

---

## 🎯 Current Situation

### What Works Now:
1. ✅ Database columns exist (added by migration)
2. ✅ Backend model recognizes the fields
3. ✅ Delivery fee calculation uses them correctly
4. ✅ Default values populated (100 for ready, 150 for prepared)

### What's Missing:
❌ **Frontend form doesn't show these new fields!**

Currently, sellers/admins see only ONE delivery fee field:
- Located in: `FastFoodForm.jsx` around line 2628
- Shows as "Delivery Fee (Ksh)"
- This is the OLD `deliveryFee` field
- Does NOT set `prepareOnOrderDeliveryFee` or `readyToOrderDeliveryFee`

---

## 📝 Where Delivery Fees Are Set

### 1. **FastFood Creation/Edit Form** (Primary Location)
**File:** `frontend/src/modules/fastfood/pages/FastFoodForm.jsx`

**Current Form Location:** Line ~2612-2650

**Who Can Access:**
- **Sellers**: Can create/edit their own fastfoods
- **Admins**: Can manage all fastfoods

**Current Fields Shown:**
```jsx
{!isSellerContext && (
  <>
    {/* Delivery Fee Type */}
    <select name="deliveryFeeType">
      <option value="fixed">Fixed Amount (Ksh)</option>
      <option value="percentage">Percentage (%)</option>
      <option value="free">Free Delivery</option>
    </select>

    {/* OLD: Single Delivery Fee field */}
    {formData.deliveryFeeType !== 'free' && (
      <Input
        name="deliveryFee"
        placeholder="e.g. 100"
      />
    )}
  </>
)}
```

**What SHOULD Be Shown:**
```jsx
{!isSellerContext && (
  <>
    {/* Show different fields based on preparation type */}
    
    {/* For READY ONLY items */}
    {formData.preparationType === 'ready' && (
      <Input
        name="readyToOrderDeliveryFee"
        label="Ready to Order Delivery Fee (Ksh)"
        placeholder="e.g., 100"
      />
    )}
    
    {/* For MADE TO ORDER ONLY items */}
    {formData.preparationType === 'made_to_order' && formData.readyQuantity <= 0 && (
      <Input
        name="prepareOnOrderDeliveryFee"
        label="Prepare on Order Delivery Fee (Ksh)"
        placeholder="e.g., 150"
      />
    )}
    
    {/* For BOTH MODE items */}
    {formData.preparationType === 'made_to_order' && formData.readyQuantity > 0 && (
      <>
        <Input
          name="readyToOrderDeliveryFee"
          label="Ready to Order Delivery Fee (Ksh)"
          placeholder="e.g., 100 (lower for quick delivery)"
        />
        <Input
          name="prepareOnOrderDeliveryFee"
          label="Prepare on Order Delivery Fee (Ksh)"
          placeholder="e.g., 150 (higher for fresh preparation)"
        />
      </>
    )}
  </>
)}
```

---

### 2. **Script-Based Update** (Bulk Update)
**File:** `backend/update-fastfood-delivery-fees.js`

**Purpose:** Set default delivery fees for existing items

**Command:**
```bash
node backend/update-fastfood-delivery-fees.js
```

**What It Does:**
- Reads all existing fastfood items
- Sets `readyToOrderDeliveryFee = 100` for ready items
- Sets `prepareOnOrderDeliveryFee = 150` for made-to-order items
- For BOTH mode, sets both fees

**When To Use:**
- After migration to populate existing items
- To reset fees to defaults
- To update fees in bulk

---

### 3. **Backend API** (Programmatic)
**Route:** `POST /api/fast-food` or `PUT /api/fast-food/:id`

**Request Body:**
```json
{
  "name": "Burger",
  "preparationType": "made_to_order",
  "readyQuantity": 5,
  "prepareOnOrderDeliveryFee": 150,
  "readyToOrderDeliveryFee": 100
}
```

**Who Can Use:**
- Frontend form (when properly connected)
- API clients
- Admin scripts

---

## ⏰ When Delivery Fees Are Set

### Timeline:

1. **Item Creation** (Initial Setup)
   - Seller creates fastfood item
   - Should set delivery fees based on preparation type
   - Currently defaults to NULL if not set

2. **Item Editing** (Updates)
   - Seller/Admin edits existing item
   - Can change delivery fees
   - Should update when preparation type changes

3. **Preparation Type Change** (Mode Switch)
   - Seller changes from "Ready" to "Made to Order" or vice versa
   - Should show appropriate fee fields
   - May need to set new fees

4. **BOTH Mode Activation** (Third Radio Button)
   - Seller clicks "BOTH (Flexible)" radio button
   - Should show BOTH fee fields
   - Must set both fees

5. **Migration/Bulk Update** (System-Wide)
   - Run script to set defaults for all items
   - Typically done once after feature deployment

---

## 🔧 Current Workflow (As-Is)

### For Sellers:

**Creating New FastFood:**
1. Go to Seller Dashboard → FastFood Management
2. Click "Add FastFood"
3. Fill form including preparation type
4. See ONE `deliveryFee` field (old field)
5. Set fee (goes to `deliveryFee` column)
6. Submit
7. ❌ `prepareOnOrderDeliveryFee` and `readyToOrderDeliveryFee` remain NULL

**Editing Existing FastFood:**
1. Click "Edit" on fastfood item
2. See current `deliveryFee` value
3. Can change it
4. ❌ Cannot see/set new fee fields

### For Admins:

**Same as sellers** - no additional fields visible in current UI

---

## ✅ Desired Workflow (To-Be)

### For Sellers Creating/Editing:

**Step 1: Choose Preparation Type**
```
○ Ready Only
○ Made to Order Only  
○ BOTH (Flexible)
```

**Step 2: Fee Fields Auto-Show Based on Choice**

**If "Ready Only" selected:**
```
┌─────────────────────────────────────────┐
│ Ready to Order Delivery Fee (Ksh) *     │
│ [  100  ]                                │
│ Lower fee for quick delivery             │
└─────────────────────────────────────────┘
```

**If "Made to Order Only" selected:**
```
┌─────────────────────────────────────────┐
│ Prepare on Order Delivery Fee (Ksh) *   │
│ [  150  ]                                │
│ Higher fee for fresh preparation         │
└─────────────────────────────────────────┘
```

**If "BOTH (Flexible)" selected:**
```
┌─────────────────────────────────────────┐
│ Ready to Order Delivery Fee (Ksh) *     │
│ [  100  ]                                │
│ Fee when customer orders from            │
│ "Ready to Eat" section                   │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│ Prepare on Order Delivery Fee (Ksh) *   │
│ [  150  ]                                │
│ Fee when customer orders from            │
│ "Prepared on Order" section              │
└─────────────────────────────────────────┘
```

**Step 3: Save**
- Backend receives appropriate fee fields
- Stores in correct database columns
- Used in delivery fee calculation

---

## 🗂️ Files That Need Updates

### 1. Frontend Form Component
**File:** `frontend/src/modules/fastfood/pages/FastFoodForm.jsx`

**Changes Needed:**
- Add `prepareOnOrderDeliveryFee` and `readyToOrderDeliveryFee` to formData state
- Add conditional rendering of fee fields based on `preparationType` and `readyQuantity`
- Update form submission to include new fields
- Add validation for required fees

**Lines to Modify:** ~140-150 (formData state), ~2612-2650 (delivery fee section)

### 2. Backend Controller (Already Good)
**File:** `backend/modules/fastfood/controllers/controller.js`

✅ Already accepts these fields in create/update endpoints

### 3. Backend Model (Already Good)
**File:** `backend/modules/fastfood/models/FastFood.js`

✅ Already has field definitions (we added them)

---

## 🎨 Recommended UI Design

### Visual Mockup:

```
┌────────────────────────────────────────────────────────┐
│  Preparation & Delivery Configuration                  │
├────────────────────────────────────────────────────────┤
│                                                         │
│  Preparation Type *                                    │
│  ○ 🍽️  Ready Only - Pre-made, quick delivery         │
│  ○ 👨‍🍳 Made to Order Only - Fresh on demand            │
│  ● 🔥⚡ BOTH (Flexible) - Customer chooses             │
│                                                         │
│  Ready Quantity: [ 5 ]                                 │
│  ℹ️  Items available as ready-to-eat                   │
│                                                         │
│  ┌──────────────────────────────────────────────────┐ │
│  │ 💰 Delivery Fees                                  │ │
│  ├──────────────────────────────────────────────────┤ │
│  │                                                   │ │
│  │  Ready to Order Fee (Ksh) *                      │ │
│  │  ┌─────────────────────────────────────────┐    │ │
│  │  │ 100                                      │    │ │
│  │  └─────────────────────────────────────────┘    │ │
│  │  💡 Lower fee - Faster delivery from stock       │ │
│  │                                                   │ │
│  │  Prepare on Order Fee (Ksh) *                    │ │
│  │  ┌─────────────────────────────────────────┐    │ │
│  │  │ 150                                      │    │ │
│  │  └─────────────────────────────────────────┘    │ │
│  │  💡 Higher fee - Fresh preparation required      │ │
│  │                                                   │ │
│  └──────────────────────────────────────────────────┘ │
│                                                         │
│  ℹ️  Customers ordering from "Ready to Eat" section   │
│     pay KES 100. Those ordering from "Prepared on     │
│     Order" section pay KES 150.                        │
│                                                         │
└────────────────────────────────────────────────────────┘
```

---

## 🚀 Implementation Steps

### Phase 1: Update Form State
```jsx
const [formData, setFormData] = useState({
  // ... existing fields
  prepareOnOrderDeliveryFee: '',
  readyToOrderDeliveryFee: '',
});
```

### Phase 2: Add Conditional Rendering
```jsx
{/* Delivery Fees Section */}
{!isSellerContext && renderDeliveryFeeFields()}
```

### Phase 3: Create Helper Function
```jsx
const renderDeliveryFeeFields = () => {
  const isReady = formData.preparationType === 'ready';
  const isMadeToOrder = formData.preparationType === 'made_to_order';
  const isBoth = isMadeToOrder && formData.readyQuantity > 0;
  
  return (
    <div className="space-y-4">
      {(isReady || isBoth) && (
        <Input
          name="readyToOrderDeliveryFee"
          label="Ready to Order Fee (Ksh)"
          value={formData.readyToOrderDeliveryFee}
          onChange={handleInputChange}
          required
        />
      )}
      
      {(isMadeToOrder || isBoth) && (
        <Input
          name="prepareOnOrderDeliveryFee"
          label="Prepare on Order Fee (Ksh)"
          value={formData.prepareOnOrderDeliveryFee}
          onChange={handleInputChange}
          required
        />
      )}
    </div>
  );
};
```

### Phase 4: Update Form Submission
```jsx
const payload = {
  // ... existing fields
  prepareOnOrderDeliveryFee: parseFloat(formData.prepareOnOrderDeliveryFee) || null,
  readyToOrderDeliveryFee: parseFloat(formData.readyToOrderDeliveryFee) || null,
};
```

---

## 📊 Current Data State

**Check Current Fees:**
```bash
node backend/check-fastfood-fees.js
```

**Update All Items:**
```bash
node backend/update-fastfood-delivery-fees.js
```

**Database Query:**
```sql
SELECT 
  id,
  name,
  preparationType,
  readyQuantity,
  deliveryFee,
  prepareOnOrderDeliveryFee,
  readyToOrderDeliveryFee
FROM FastFoods;
```

---

## ⚠️ Important Notes

1. **Backward Compatibility:**
   - Old `deliveryFee` field still exists
   - System falls back to it if new fields are NULL
   - Keeps existing items working

2. **Validation:**
   - BOTH mode items MUST have both fees set
   - Ready only items need readyToOrderDeliveryFee
   - Made-to-order only items need prepareOnOrderDeliveryFee

3. **User Experience:**
   - Show only relevant fields based on preparation type
   - Provide helpful hints about which fee applies when
   - Show live preview of fees in both sections for BOTH mode

4. **Admin Control:**
   - Admins can set/override fees for any item
   - Sellers can set fees for their own items
   - System-wide defaults via script

---

## ✅ Summary

**Current Status:**
- ✅ Database: Ready
- ✅ Backend: Ready
- ✅ Calculation: Working
- ❌ Frontend Form: **Needs Update**

**Next Action:**
Add the two new fee input fields to `FastFoodForm.jsx` with conditional rendering based on preparation type.

---

**Last Updated:** November 24, 2026  
**Status:** Documentation Complete - Implementation Pending
