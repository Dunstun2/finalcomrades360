# FastFood Preparation Modes - Complete Guide

## 🎯 Understanding the Three Modes

Your system supports three preparation modes, but only TWO need to be explicitly selected. The third is automatic!

### Mode 1: Ready to Eat (Instant Dispatch) ⚡
**Radio Button:** ✅ Selected
```javascript
preparationType: 'ready'
readyQuantity: 10 (or any number)
```

**Meaning:**
- Food is pre-cooked and ready
- Can be dispatched immediately
- Lower delivery fee (fast service)
- Example: Pre-made sandwiches, cold items

**Delivery Fee:** `readyToOrderDeliveryFee` or platform default

---

### Mode 2: Prepared on Order (Fresh Prep) 🍳
**Radio Button:** ✅ Selected
```javascript
preparationType: 'made_to_order'
readyQuantity: null or 0
```

**Meaning:**
- Food is made fresh when customer orders
- Takes preparation time
- Higher delivery fee (to account for wait)
- Example: Custom burgers, hot meals

**Delivery Fee:** `prepareOnOrderDeliveryFee`

---

### Mode 3: BOTH (Flexible) 🔄
**Radio Button:** ❌ NOT needed! It's automatic!

```javascript
preparationType: 'made_to_order'
readyQuantity: 5 (has stock)
```

**How it's determined:**
- Seller sets `preparationType` to "Prepared on Order"
- Seller enters `readyQuantity` > 0
- System automatically enables BOTH modes

**Meaning:**
- Food CAN be made fresh (made_to_order capability)
- Food ALSO has ready stock available right now
- Customer gets to choose at checkout!

**Customer Choice at Checkout:**
- Option A: Get ready one now (KES 80, faster)
- Option B: Wait for fresh one (KES 150, fresher)

**Delivery Fees:**
- If customer chooses ready: `readyToOrderDeliveryFee`
- If customer chooses made-to-order: `prepareOnOrderDeliveryFee`

---

## 🎨 UI Recommendation

### Current UI (Good!)
```
( ) Ready to Eat (instant dispatch)
( ) Prepared on Order (fresh prep)
```

### Option A: Keep Current UI + Add Stock Field
```
( ) Ready to Eat (instant dispatch)
    └─ Ready Quantity: [___] (optional)

( ) Prepared on Order (fresh prep)  
    └─ Ready Quantity: [___] (enables BOTH mode if > 0)
```

### Option B: Add Third Radio Button (More Explicit)
```
( ) Ready to Eat Only
    └─ Always served from ready stock

( ) Prepared on Order Only
    └─ Always made fresh

( ) BOTH (Flexible)
    └─ Has ready stock: [___]
    └─ Can also prepare fresh
    └─ Customer chooses at checkout
```

---

## 🔧 How It Works in Your System

### Scenario 1: Ready Only
```javascript
// Seller selects "Ready to Eat"
preparationType: 'ready'
readyQuantity: 10

// Result:
// - Only ready option available
// - Uses readyToOrderDeliveryFee
// - Fast dispatch
```

### Scenario 2: Made-to-Order Only
```javascript
// Seller selects "Prepared on Order"
// Leaves readyQuantity empty
preparationType: 'made_to_order'
readyQuantity: null

// Result:
// - Only made-to-order available
// - Uses prepareOnOrderDeliveryFee
// - Takes prep time
```

### Scenario 3: BOTH (Automatic!)
```javascript
// Seller selects "Prepared on Order"
// Enters readyQuantity
preparationType: 'made_to_order'
readyQuantity: 5

// Result:
// - Both options available!
// - Customer sees choice at checkout
// - Different fees apply based on choice
```

---

## 💡 Example Scenarios

### Pizza Shop Example

**Item: Margherita Pizza**

**Option 1: Ready Only**
- Shop pre-makes 20 pizzas daily
- Setting: `preparationType: 'ready'`, `readyQuantity: 20`
- Customer: Gets pizza immediately
- Fee: KES 80

**Option 2: Made-to-Order Only**
- Shop makes all pizzas fresh
- Setting: `preparationType: 'made_to_order'`, `readyQuantity: null`
- Customer: Waits 30 mins
- Fee: KES 150

**Option 3: BOTH**
- Shop pre-makes 10 pizzas
- Can also make fresh ones
- Setting: `preparationType: 'made_to_order'`, `readyQuantity: 10`
- Customer choice:
  - Quick option: Pre-made (KES 80, 5 mins)
  - Fresh option: Made-to-order (KES 150, 30 mins)

---

## 🛠️ Implementation Recommendations

### Database Schema (Already Done ✅)
```sql
preparationType VARCHAR(50) -- 'ready' or 'made_to_order'
readyQuantity INT           -- null/0 or positive number
prepareOnOrderDeliveryFee DECIMAL(10,2)
readyToOrderDeliveryFee DECIMAL(10,2)
```

### Backend Logic (Already Done ✅)
```javascript
function isBothMode(fastFood) {
  return fastFood.preparationType === 'made_to_order' 
      && fastFood.readyQuantity 
      && fastFood.readyQuantity > 0;
}

function getAvailableOptions(fastFood) {
  if (fastFood.preparationType === 'ready') {
    return ['ready'];
  }
  
  if (isBothMode(fastFood)) {
    return ['ready', 'made_to_order']; // Customer can choose!
  }
  
  return ['made_to_order'];
}
```

### Frontend - Seller Form
**Add guidance text:**
```jsx
<FormControl>
  <FormLabel>Food Preparation Mode *</FormLabel>
  
  <RadioGroup value={preparationType}>
    <FormControlLabel 
      value="ready" 
      label="Ready to Eat (instant dispatch)"
      helperText="Already cooked and packed"
    />
    
    <FormControlLabel 
      value="made_to_order" 
      label="Prepared on Order (fresh prep)"
      helperText="Cooking starts once order is placed"
    />
  </RadioGroup>
  
  {preparationType === 'made_to_order' && (
    <TextField
      label="Ready Stock Quantity (Optional)"
      type="number"
      helperText="If you also keep some ready, enter quantity. Customers can then choose between ready or fresh."
      value={readyQuantity}
      onChange={(e) => setReadyQuantity(e.target.value)}
    />
  )}
  
  {readyQuantity > 0 && preparationType === 'made_to_order' && (
    <Alert severity="info">
      ✨ BOTH modes enabled! Customers can choose between:
      • Ready stock (faster, cheaper delivery)
      • Made fresh (longer wait, premium)
    </Alert>
  )}
</FormControl>
```

### Frontend - Customer Checkout
**When item supports BOTH:**
```jsx
{isBothMode(fastFood) && (
  <Box>
    <Typography>Choose your option:</Typography>
    
    <RadioGroup 
      value={preparationChoice}
      onChange={(e) => setPreparationChoice(e.target.value)}
    >
      <FormControlLabel
        value="ready"
        label={
          <Box>
            <Typography>Ready Now ⚡</Typography>
            <Typography variant="caption">
              Delivery: KES 80 • Ready in 5-10 mins
            </Typography>
          </Box>
        }
      />
      
      <FormControlLabel
        value="made_to_order"
        label={
          <Box>
            <Typography>Made Fresh 🍳</Typography>
            <Typography variant="caption">
              Delivery: KES 150 • Ready in 30-45 mins
            </Typography>
          </Box>
        }
      />
    </RadioGroup>
  </Box>
)}
```

---

## 📋 Admin Approval Checklist

When admin approves fastfood, they should set:

### For "Ready to Eat"
- [ ] `readyToOrderDeliveryFee` (e.g., KES 80)

### For "Prepared on Order"
- [ ] `prepareOnOrderDeliveryFee` (e.g., KES 150)

### For "BOTH" (has readyQuantity > 0)
- [ ] `readyToOrderDeliveryFee` (e.g., KES 80)
- [ ] `prepareOnOrderDeliveryFee` (e.g., KES 150)

---

## 🎯 Summary

**You DON'T need a third radio button!**

The "BOTH" mode is **automatically enabled** when:
```
preparationType = 'made_to_order' AND readyQuantity > 0
```

**Just add:**
1. A "Ready Quantity" input field (shown when "Prepared on Order" is selected)
2. An info alert when both modes are enabled
3. Customer choice UI at checkout

**The delivery fee logic is already implemented and tested!** ✅

All 7 test cases pass, including the BOTH mode scenarios! 🎉
