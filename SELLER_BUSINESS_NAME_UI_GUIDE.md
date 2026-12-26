# Seller Business Name - Contextual UI Guide

## 📋 Overview

The **Business Name field** in Seller Profile dynamically changes its label, placeholder, and examples based on what the seller chose to sell.

---

## 🎨 Visual Examples

### Scenario 1: FastFood Seller

**What Seller Selected:**
- ✅ Fast Food & Meals
- ❌ Physical Products
- ❌ Services

**Business Name Field Shows:**
```
┌─────────────────────────────────────────────────────────┐
│ 👨‍🍳 Kitchen Name *                                       │
├─────────────────────────────────────────────────────────┤
│ [ e.g., Mama's Kitchen, Joe's BBQ                     ] │
├─────────────────────────────────────────────────────────┤
│ Your kitchen name that customers will see               │
│                                                         │
│ [Mama's Kitchen] [Urban Grill] [Spice Corner]         │
│  ← Click to use example                                │
└─────────────────────────────────────────────────────────┘
```

---

### Scenario 2: Product Seller

**What Seller Selected:**
- ❌ Fast Food & Meals
- ✅ Physical Products
- ❌ Services

**Business Name Field Shows:**
```
┌─────────────────────────────────────────────────────────┐
│ 🏪 Business / Store Name *                              │
├─────────────────────────────────────────────────────────┤
│ [ e.g., Tech Shop Kenya, Fashion Hub                  ] │
├─────────────────────────────────────────────────────────┤
│ Your store name that customers will see                 │
│                                                         │
│ [Tech Shop Kenya] [Fashion Hub] [Green Mart]          │
│  ← Click to use example                                │
└─────────────────────────────────────────────────────────┘
```

---

### Scenario 3: Service Provider

**What Seller Selected:**
- ❌ Fast Food & Meals
- ❌ Physical Products
- ✅ Services

**Business Name Field Shows:**
```
┌─────────────────────────────────────────────────────────┐
│ 🔧 Service Provider Name *                              │
├─────────────────────────────────────────────────────────┤
│ [ e.g., QuickFix Plumbing, Clean Pro                 ] │
├─────────────────────────────────────────────────────────┤
│ Your service provider name that customers will see      │
│                                                         │
│ [QuickFix Plumbing] [Clean Pro Services] [TechRepair] │
│  ← Click to use example                                │
└─────────────────────────────────────────────────────────┘
```

---

### Scenario 4: Multi-Category Seller (Priority: FastFood > Product > Service)

**What Seller Selected:**
- ✅ Fast Food & Meals
- ✅ Physical Products
- ✅ Services

**Business Name Field Shows:**
```
┌─────────────────────────────────────────────────────────┐
│ 👨‍🍳 Kitchen Name *                                       │
│ (FastFood has priority)                                 │
└─────────────────────────────────────────────────────────┘
```

**Why FastFood Priority?**
- FastFood requires immediate, location-specific identity
- Most time-sensitive offerings
- Clear customer expectation

---

## 🔄 Seller Flow

### Step 1: Choose What to Sell
```
┌─────────────────────────────────────────┐
│  What Do You Sell?                      │
├─────────────────────────────────────────┤
│  ☐ Physical Products                    │
│  ☑ Fast Food & Meals        ← Selected │
│  ☐ Services                             │
└─────────────────────────────────────────┘
```

### Step 2: Business Name Field Updates
```
Label changes from:
"Business / Store Name" 
       ↓
"👨‍🍳 Kitchen Name"
```

### Step 3: Seller Fills Form
```
Input: "Mama's Kitchen"
```

### Step 4: Name Used Everywhere
```
✅ FastFood listings: "👨‍🍳 Mama's Kitchen - Burger"
✅ Order notifications: "New order from Mama's Kitchen"
✅ Delivery agent pickups: "Pickup from Mama's Kitchen"
```

---

## 💻 Implementation Details

### Backend
```javascript
// backend/utils/businessNameUtils.js
getBusinessNameLabel('fastfood')
// Returns: { label: 'Kitchen Name', icon: '👨‍🍳', ... }

getBusinessNameLabel('product')
// Returns: { label: 'Business / Store Name', icon: '🏪', ... }

getBusinessNameLabel('service')
// Returns: { label: 'Service Provider Name', icon: '🔧', ... }
```

### Frontend
```javascript
// frontend/src/utils/businessNameUtils.js
import { getBusinessNameLabel } from '@/utils/businessNameUtils';

// Detect context from seller preferences
const context = useMemo(() => {
  if (formData.sellsFastFood) return 'fastfood';
  if (formData.sellsProducts) return 'product';
  if (formData.offersServices) return 'service';
  return 'default';
}, [formData.sellsFastFood, formData.sellsProducts, formData.offersServices]);

// Get label info
const labelInfo = getBusinessNameLabel(context);

// Use in form
<label>{labelInfo.icon} {labelInfo.label} *</label>
<input placeholder={labelInfo.placeholder} />
<p>{labelInfo.helpText}</p>
```

---

## 🎯 Priority Logic

When seller selects multiple categories:

```javascript
Priority Order:
1. FastFood (most urgent/location-specific)
2. Products (physical goods)
3. Services (appointment-based)
4. Default (fallback)
```

**Example:**
- Seller sells FastFood + Products
- Label shows: "👨‍🍳 Kitchen Name"
- Same name used for both FastFood and Product listings
- One identity across all offerings

---

## ✅ Validation

**All contexts:**
- Required: Yes
- Min length: 2 characters
- Max length: 100 characters

**Error messages are contextual:**
```javascript
// FastFood seller sees:
"❌ Please provide: Kitchen Name"

// Product seller sees:
"❌ Please provide: Business / Store Name"

// Service provider sees:
"❌ Please provide: Service Provider Name"
```

---

## 📱 User Experience

### Benefit 1: Clear Terminology
```
Seller selling food sees "Kitchen Name" ← Makes sense!
Not "Business Name" ← Too generic
```

### Benefit 2: Relevant Examples
```
FastFood: "Mama's Kitchen", "Joe's BBQ"
Products: "Tech Shop Kenya", "Fashion Hub"
Services: "QuickFix Plumbing", "Clean Pro"
```

### Benefit 3: One-Click Examples
```
[Mama's Kitchen] ← Click to use
Automatically fills the input field
```

### Benefit 4: Consistent Identity
```
One name for all seller's offerings
No confusion for customers
Easy to remember and find
```

---

## 🚀 Where It's Used

### 1. Seller Profile (Set Once)
```
frontend/src/modules/seller/pages/SellerProfile.jsx
└─ Business Location Tab
   └─ Contextual Business Name Field
```

### 2. Item Forms (Read-Only Display)
```
✅ FastFood Form: Shows kitchen name (not editable)
✅ Product Form: Shows store name (not editable)
✅ Service Form: Shows provider name (not editable)
```

### 3. Customer-Facing Display
```
✅ FastFood cards: "👨‍🍳 Mama's Kitchen"
✅ Product cards: "🏪 Tech Shop Kenya"
✅ Service cards: "🔧 QuickFix Plumbing"
```

### 4. Order Management
```
✅ Order notifications
✅ Delivery agent instructions
✅ Customer communications
```

---

## 📊 Database

**Single Field:**
```sql
User.businessName VARCHAR(255)
```

**Value Examples:**
```sql
-- FastFood seller
businessName = "Mama's Kitchen"

-- Product seller
businessName = "Tech Shop Kenya"

-- Service provider
businessName = "QuickFix Plumbing"

-- Multi-category seller
businessName = "Comrades Hub"  ← One name for all
```

---

## ✅ Summary

| Aspect | Details |
|--------|---------|
| **Set Where** | Seller Profile (Business Location tab) |
| **Set When** | Once during profile setup |
| **Used Where** | All listings, orders, notifications |
| **Contextual Labels** | Kitchen Name / Store Name / Provider Name |
| **Priority** | FastFood > Product > Service |
| **Validation** | 2-100 characters, required |

**Status:** ✅ Implemented and ready to use

---

**Last Updated:** November 24, 2026  
**Files Updated:**
- `frontend/src/modules/seller/pages/SellerProfile.jsx`
- `frontend/src/utils/businessNameUtils.js` (created)
- `backend/utils/businessNameUtils.js` (created)
