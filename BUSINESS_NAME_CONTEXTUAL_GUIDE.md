# Business Name System - Single Field, Multiple Contexts ✅

## 📋 Overview

The `businessName` field serves as a **contextual business identity** that changes its label based on what the seller is offering:

| Context | Display Label | Examples |
|---------|---------------|----------|
| **FastFood** | 👨‍🍳 Kitchen Name | Mama's Kitchen, Joe's BBQ, Urban Grill |
| **Products** | 🏪 Business / Store Name | Tech Shop Kenya, Fashion Hub, Green Mart |
| **Services** | 🔧 Service Provider Name | QuickFix Plumbing, Clean Pro, TechRepair |

**Database:** ONE field → `User.businessName`  
**Frontend:** THREE labels → Context-aware display

---

## 🗄️ Database

```sql
-- User table
businessName VARCHAR(255) NULL
COMMENT 'Business identity: Kitchen Name (fastfood), Store/Business Name (products), Service Provider Name (services)'
```

---

## 🎯 Why One Field?

✅ Sellers can sell multiple types (e.g., fastfood + products)  
✅ One business identity across all platforms  
✅ Simple to manage and query  
✅ Set once, use everywhere

---

## 💻 Implementation

### Backend Utility

**File:** `backend/utils/businessNameUtils.js`

```javascript
const { getBusinessNameLabel } = require('../utils/businessNameUtils');

// Get contextual label
const label = getBusinessNameLabel('fastfood');
// Returns: { label: 'Kitchen Name', placeholder: '...', icon: '👨‍🍳', ... }

const label = getBusinessNameLabel('product');
// Returns: { label: 'Business / Store Name', icon: '🏪', ... }

const label = getBusinessNameLabel('service');
// Returns: { label: 'Service Provider Name', icon: '🔧', ... }
```

### Frontend Utility

**File:** `frontend/src/utils/businessNameUtils.js`

```javascript
import { getBusinessNameLabel } from '@/utils/businessNameUtils';

// In FastFood form
const labelInfo = getBusinessNameLabel('fastfood');
<Label>{labelInfo.icon} {labelInfo.label} *</Label>
// Shows: "👨‍🍳 Kitchen Name *"

// In Product form
const labelInfo = getBusinessNameLabel('product');
<Label>{labelInfo.icon} {labelInfo.label} *</Label>
// Shows: "🏪 Business / Store Name *"

// In Service form
const labelInfo = getBusinessNameLabel('service');
<Label>{labelInfo.icon} {labelInfo.label} *</Label>
// Shows: "🔧 Service Provider Name *"
```

---

## 📝 Usage in Forms

### FastFood Form
```jsx
import { getBusinessNameLabel } from '@/utils/businessNameUtils';

const FastFoodForm = () => {
  const businessLabel = getBusinessNameLabel('fastfood');
  
  return (
    <div>
      <Label htmlFor="businessName">
        {businessLabel.icon} {businessLabel.label}
        {businessLabel.required && <span className="text-red-500">*</span>}
      </Label>
      <Input
        id="businessName"
        name="businessName"
        value={formData.businessName}
        onChange={handleChange}
        placeholder={businessLabel.placeholder}
      />
      <p className="text-xs text-gray-500 mt-1">
        {businessLabel.helpText}
      </p>
    </div>
  );
};
```

### Product Form
```jsx
const ProductForm = () => {
  const businessLabel = getBusinessNameLabel('product');
  // Same structure, different label!
};
```

### Service Form
```jsx
const ServiceForm = () => {
  const businessLabel = getBusinessNameLabel('service');
  // Same structure, different label!
};
```

---

## 🎨 Display Examples

### In FastFood Card
```jsx
<div className="seller-info">
  <span className="icon">👨‍🍳</span>
  <span className="name">{fastfood.vendorDetail?.businessName || 'Unknown Kitchen'}</span>
</div>
```

### In Product Card
```jsx
<div className="seller-info">
  <span className="icon">🏪</span>
  <span className="name">{product.seller?.businessName || 'Unknown Store'}</span>
</div>
```

### In Service Card
```jsx
<div className="seller-info">
  <span className="icon">🔧</span>
  <span className="name">{service.provider?.businessName || 'Unknown Provider'}</span>
</div>
```

---

## ✅ Validation Rules

**All Contexts:**
- Required: Yes
- Min Length: 2 characters
- Max Length: 100 characters
- Allowed: Letters, numbers, spaces, punctuation

**Examples:**
- ✅ "Mama's Kitchen"
- ✅ "Joe's BBQ & Grill"
- ✅ "Tech Shop Kenya Ltd."
- ✅ "24/7 QuickFix"
- ❌ "A" (too short)
- ❌ "" (empty)

---

## 🔄 Migration Path

### For Existing Users

**Current State:**
- Some users have `businessName` set
- Some have NULL

**Action Required:**
1. Encourage sellers to set their business name
2. Show prompt on first login/listing
3. Can auto-generate from name as fallback

**Example Prompt:**
```
📝 Complete Your Profile
To list items, please set your business identity:

[FastFood Sellers] → Set your Kitchen Name
[Product Sellers] → Set your Store/Business Name  
[Service Providers] → Set your Service Provider Name

This name will be shown to customers.
```

---

## 📊 Database Queries

### Get Kitchen Name (FastFood Context)
```sql
SELECT 
  u.businessName as kitchenName,
  ff.name as foodName
FROM FastFoods ff
JOIN Users u ON u.id = ff.vendor;
```

### Get Store Name (Product Context)
```sql
SELECT 
  u.businessName as storeName,
  p.name as productName
FROM Products p
JOIN Users u ON u.id = p.sellerId;
```

### Get Provider Name (Service Context)
```sql
SELECT 
  u.businessName as providerName,
  s.title as serviceTitle
FROM Services s
JOIN Users u ON u.id = s.providerId;
```

---

## 🚀 Implementation Checklist

### Backend
- [x] Update User model comment
- [x] Create businessNameUtils.js
- [x] Add validation helpers
- [ ] Add to profile completion check
- [ ] Add to onboarding flow

### Frontend
- [x] Create businessNameUtils.js
- [ ] Update FastFood forms
- [ ] Update Product forms
- [ ] Update Service forms
- [ ] Update seller profile page
- [ ] Update display components (cards, lists)
- [ ] Add validation messages

### Documentation
- [x] Create this guide
- [ ] Update API documentation
- [ ] Update seller onboarding guide

---

## 📱 User Experience

### Seller Journey

**Step 1: Profile Setup**
```
👤 Personal Profile
├─ Name: Rose Wanjiru
├─ Phone: +254712345678
└─ Email: rose@example.com

💼 Business Profile
├─ What do you sell? [FastFood] [Products] [Services]
└─ Kitchen Name: [ Mama's Kitchen ]  ← Context-aware label
```

**Step 2: Creating Listings**
```
When creating fastfood:
"Listed by: 👨‍🍳 Mama's Kitchen"

When creating products:
"Sold by: 🏪 Mama's Kitchen"

When creating services:
"Provided by: 🔧 Mama's Kitchen"
```

**Step 3: Customer View**
```
Customer browsing fastfood:
"👨‍🍳 Mama's Kitchen - Classic Burger"

Customer browsing products:
"🏪 Mama's Kitchen - Kitchen Utensils"
```

---

## 🎯 Key Points

1. **Single Field** - `businessName` stores everything
2. **Context-Aware Labels** - UI changes based on form/page context
3. **Consistent Identity** - Same name across all offerings
4. **User-Friendly** - Sellers see relevant terminology
5. **Flexible** - Works for single or multi-category sellers

---

## 📞 Examples By Category

### FastFood Sellers
```
Kitchen Names:
✅ Mama's Kitchen
✅ Joe's BBQ Pit
✅ Urban Grill House
✅ Spice Corner
✅ The Burger Joint
```

### Product Sellers
```
Store Names:
✅ Tech Shop Kenya
✅ Fashion Hub Nairobi
✅ Green Mart
✅ Quality Electronics
✅ Home & Living Store
```

### Service Providers
```
Provider Names:
✅ QuickFix Plumbing
✅ Clean Pro Services
✅ TechRepair Hub
✅ Home Care Solutions
✅ Smart Electricians
```

---

## ✅ Summary

| Aspect | Details |
|--------|---------|
| **Database Field** | `User.businessName` (single field) |
| **Contexts** | FastFood, Product, Service |
| **Labels** | Kitchen Name, Business/Store Name, Service Provider Name |
| **Required** | Yes (for sellers) |
| **Max Length** | 100 characters |
| **Utilities** | Backend + Frontend helper functions |

**Status:** ✅ Utilities created, ready for implementation in forms

---

**Last Updated:** November 24, 2026  
**Files Created:**
- `backend/utils/businessNameUtils.js`
- `frontend/src/utils/businessNameUtils.js`
- User model updated
