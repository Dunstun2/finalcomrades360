# Benefit Categories & Limit Types - Complete Reference

## 📋 Overview
This document outlines all available benefit **categories** and **limit types** in the subscription system, along with usage examples and recommendations.

---

## 🏷️ BENEFIT CATEGORIES

### **1. Core Service Categories**

#### 🍽️ **Meal**
**Purpose:** Meal delivery and food service benefits  
**Examples:**
- Free meals per month
- Meal discounts
- Skip meal deliveries
- Custom meal preferences
- Dietary accommodations

**Typical Limit Types:** counter, rate, boolean

---

#### 🚚 **Delivery**
**Purpose:** Delivery and logistics benefits  
**Examples:**
- Free delivery
- Reduced delivery fees
- Priority delivery slots
- Express delivery access
- Delivery tracking features

**Typical Limit Types:** boolean, rate, counter, timebound

---

#### 🧺 **Laundry**
**Purpose:** Laundry service benefits  
**Examples:**
- Free laundry kilograms
- Laundry discounts
- Express laundry service
- Premium detergent options

**Typical Limit Types:** counter, rate, boolean

---

#### 🛠️ **Service**
**Purpose:** General service bookings (cleaning, errands, etc.)  
**Examples:**
- Free service bookings
- Service discounts
- Priority scheduling
- Recurring service packages

**Typical Limit Types:** counter, rate, boolean, priority

---

### **2. Business & Seller Categories**

#### 👁️ **Visibility**
**Purpose:** Product and seller visibility enhancements  
**Examples:**
- Featured product placement
- Boosted search results
- Homepage banner slots
- Category page highlights
- "Sponsored" badge

**Typical Limit Types:** counter, boolean, tier

---

#### 📢 **Marketing**
**Purpose:** Marketing and promotional tools  
**Examples:**
- Free marketing campaign credits
- Promoted product limits
- Email blast allowance
- SMS marketing credits
- Social media promotion

**Typical Limit Types:** counter, quota, value

---

#### 📈 **Analytics**
**Purpose:** Data and reporting features  
**Examples:**
- Advanced analytics dashboard
- Real-time reporting
- Export reports (PDF/Excel)
- Custom report generation
- Historical data retention

**Typical Limit Types:** boolean, tier, timebound

---

#### 🔒 **Limits**
**Purpose:** Usage limits and capacity constraints  
**Examples:**
- Maximum products
- Maximum categories
- Maximum orders per day
- Storage limits
- Team member limits

**Typical Limit Types:** counter, quota

---

#### 📦 **Inventory** ✨ NEW
**Purpose:** Stock and warehouse management  
**Examples:**
- Warehouse stock tracking
- Low stock alerts
- Automated reorder points
- Batch management
- Inventory auditing tools
- Free inventory transit

**Typical Limit Types:** boolean, quota, counter

---

#### 🔌 **Integration** ✨ NEW
**Purpose:** Third-party integrations and API access  
**Examples:**
- API call limits
- Webhook endpoints
- Third-party app connections
- Payment gateway options
- Accounting software sync
- CRM integration

**Typical Limit Types:** quota, boolean, counter

---

### **3. Financial & Compliance Categories**

#### 💰 **Finance**
**Purpose:** Financial benefits and pricing  
**Examples:**
- Commission discounts
- Cashback rewards
- Loyalty points multipliers
- Express payout processing
- Invoice generation
- Tax report access

**Typical Limit Types:** rate, value, boolean, priority

---

#### 📋 **Compliance** ✨ NEW
**Purpose:** Regulatory and legal compliance features  
**Examples:**
- Tax report generation
- Regulatory compliance checks
- Audit log access
- GDPR compliance tools
- Financial statement exports
- Receipt management

**Typical Limit Types:** boolean, tier

---

#### 💾 **Data** ✨ NEW
**Purpose:** Data management and retention  
**Examples:**
- Data export frequency
- Backup storage limits
- Historical data retention period
- Data recovery options
- Archive access

**Typical Limit Types:** quota, timebound, boolean

---

### **4. Support & Communication Categories**

#### 🎧 **Support**
**Purpose:** Customer support features  
**Examples:**
- Priority support
- 24/7 support access
- Dedicated account manager
- Phone support access
- Live chat access
- Response time guarantees

**Typical Limit Types:** boolean, priority, timebound

---

#### 💬 **Communication** ✨ NEW
**Purpose:** Messaging and notification features  
**Examples:**
- SMS notification credits
- Email notification limits
- Push notification allowance
- WhatsApp Business API access
- Custom notification templates
- Bulk messaging capabilities

**Typical Limit Types:** quota, counter, boolean

---

### **5. Platform & Technology Categories**

#### 🔐 **Security** ✨ NEW
**Purpose:** Security and fraud protection  
**Examples:**
- Enhanced fraud detection
- Two-factor authentication
- IP whitelisting
- SSL certificate
- DDoS protection
- Security audit logs

**Typical Limit Types:** boolean, tier

---

#### ⚡ **Performance** ✨ NEW
**Purpose:** Speed and performance optimizations  
**Examples:**
- Priority API processing
- CDN access
- Image optimization
- Caching services
- Load balancing
- Uptime SLA guarantees

**Typical Limit Types:** boolean, priority, tier

---

#### 🎓 **Training** ✨ NEW
**Purpose:** Training and onboarding resources  
**Examples:**
- Onboarding sessions
- Training webinars
- Documentation access
- Video tutorials
- Certification programs

**Typical Limit Types:** boolean, counter, tier

---

#### 🎨 **Branding** ✨ NEW
**Purpose:** Custom branding and white-label features  
**Examples:**
- Custom domain
- Logo customization
- Color scheme control
- Email template branding
- White-label options
- Custom URLs

**Typical Limit Types:** boolean, tier

---

#### ⚙️ **Customization** ✨ NEW
**Purpose:** Platform customization capabilities  
**Examples:**
- Custom fields
- Workflow automation
- Custom reports
- Dashboard customization
- Email template editor
- Form builder access

**Typical Limit Types:** boolean, counter, tier

---

#### 🛒 **Orders**
**Purpose:** Order processing and management  
**Examples:**
- Order processing priority
- Bulk order tools
- Order scheduling
- Recurring orders
- Order templates

**Typical Limit Types:** boolean, priority, counter

---

## 🎯 LIMIT TYPES

### **1. boolean** ⭕
**Description:** Simple on/off toggle  
**Value Structure:**
```json
{
  "enabled": true
}
```

**Use Cases:**
- Feature access (yes/no)
- Premium features
- Tool availability

**Examples:**
- Priority support enabled
- Advanced analytics access
- API access

---

### **2. counter** 🔢
**Description:** Count-based limits with optional reset periods  
**Value Structure:**
```json
{
  "limit": 10,
  "resetPeriod": "monthly",
  "maxMealValue": 1000
}
```

**Use Cases:**
- Free items per period
- Usage allowances
- Booking limits

**Examples:**
- 5 free meals per month
- 10kg free laundry weekly
- 3 free service bookings monthly

---

### **3. rate** 📊
**Description:** Percentage-based benefits  
**Value Structure:**
```json
{
  "discountPercent": 15,
  "conditions": {
    "minOrderValue": 500
  },
  "maxDiscount": 200,
  "limit": 10,
  "resetPeriod": "monthly"
}
```

**Use Cases:**
- Discounts
- Commission reductions
- Cashback percentages

**Examples:**
- 15% meal discount
- 10% commission waiver
- 5% cashback on orders

---

### **4. value** 💵
**Description:** Fixed value benefits  
**Value Structure:**
```json
{
  "amount": 500,
  "unit": "KES"
}
```

**Units:** KES, USD, EUR, Points, Tokens, Credits

**Use Cases:**
- Fixed credit amounts
- Loyalty points
- Voucher values

**Examples:**
- 500 KES wallet credit
- 100 loyalty points
- 50 USD marketing budget

---

### **5. quota** ✨ NEW 📦
**Description:** Resource quotas with optional soft limits  
**Value Structure:**
```json
{
  "quota": 1000,
  "unit": "API calls",
  "resetPeriod": "monthly",
  "softLimit": 800,
  "warningThreshold": 90
}
```

**Units:** GB, MB, API calls, SMS, emails, requests

**Use Cases:**
- API rate limits
- Storage quotas
- Communication allowances
- Bandwidth limits

**Examples:**
- 1000 API calls per month
- 10GB storage
- 500 SMS credits
- 100GB bandwidth

**Special Features:**
- Soft limits trigger warnings
- Hard limits block usage
- Auto-renewal on reset

---

### **6. tier** ✨ NEW 🏆
**Description:** Tiered feature access levels  
**Value Structure:**
```json
{
  "tier": "Gold",
  "features": ["feature1", "feature2"],
  "upgradePath": "Platinum"
}
```

**Valid Tiers:** Basic, Bronze, Silver, Gold, Platinum, Diamond, Custom

**Use Cases:**
- Membership levels
- Feature bundles
- Service tiers

**Examples:**
- Gold tier analytics (includes all Silver + advanced features)
- Platinum seller dashboard
- Diamond support tier

**Special Features:**
- Hierarchical feature inheritance
- Upgrade/downgrade paths
- Tier-specific features

---

### **7. timebound** ✨ NEW ⏰
**Description:** Time-restricted benefits  
**Value Structure:**
```json
{
  "access247": false,
  "timeWindows": [
    {
      "start": "08:00",
      "end": "18:00",
      "days": ["Mon", "Tue", "Wed", "Thu", "Fri"]
    }
  ],
  "timezone": "Africa/Nairobi",
  "exceptions": ["2024-12-25"]
}
```

**Use Cases:**
- Time-limited access
- Business hours restrictions
- Scheduled features

**Examples:**
- 24/7 support vs business hours
- Weekend-only discounts
- Peak hour pricing
- After-hours delivery

**Special Features:**
- Multiple time windows
- Day-specific rules
- Holiday exceptions
- Timezone awareness

---

### **8. priority** ✨ NEW 🚀
**Description:** Queue priority and processing speed  
**Value Structure:**
```json
{
  "level": 8,
  "queuePosition": "vip",
  "processingSpeed": "express",
  "waitTimeReduction": 75
}
```

**Levels:** 1 (lowest) to 10 (highest)

**Queue Positions:** standard, priority, vip, urgent, express

**Use Cases:**
- Order processing priority
- Support ticket priority
- Payout processing
- Feature request priority

**Examples:**
- Priority level 9 for order processing
- VIP support queue
- Express payout (24hr vs 7 days)
- High-priority API requests

**Special Features:**
- Numeric priority levels
- Named queue positions
- Processing speed modifiers
- Wait time guarantees

---

## 🎨 CATEGORY + LIMIT TYPE COMBINATIONS

### Recommended Combinations

| Category | Recommended Limit Types | Notes |
|----------|------------------------|-------|
| Meal | counter, rate, boolean | Counter for free meals, rate for discounts |
| Delivery | boolean, rate, timebound | Timebound for time-slot restrictions |
| Finance | rate, value, boolean | Rate for percentages, value for fixed amounts |
| Support | boolean, priority, timebound | Priority for queue position |
| Analytics | boolean, tier | Tier for different analytics levels |
| Integration | quota, boolean | Quota for API limits |
| Communication | quota, counter | Quota for SMS/email credits |
| Inventory | quota, boolean, counter | Quota for storage, counter for alerts |
| Performance | priority, boolean, tier | Priority for processing speed |
| Visibility | counter, tier | Counter for promoted items |

---

## 📝 TYPE-SPECIFIC ALLOWED CATEGORIES

### Meal Plans
```
Meal, Delivery, Finance, Support, Communication, Orders
```

### Seller Plans
```
Visibility, Finance, Support, Limits, Analytics, Marketing, 
Delivery, Inventory, Integration, Security, Compliance, 
Branding, Data, Performance, Customization, Orders
```

### Laundry Plans
```
Laundry, Delivery, Support, Finance, Communication, Orders
```

### Service Plans
```
Service, Support, Finance, Communication, Orders, Training
```

### Delivery Plans
```
Delivery, Support, Finance, Performance, Orders
```

---

## 🚀 Migration SQL

```sql
-- Update Feature category ENUM
ALTER TABLE Feature MODIFY COLUMN category ENUM(
  'Analytics', 'Marketing', 'Orders', 'Finance', 'Visibility', 
  'Support', 'Delivery', 'Meal', 'Limits', 'Laundry', 'Service',
  'Inventory', 'Communication', 'Integration', 'Security', 'Compliance',
  'Training', 'Branding', 'Data', 'Performance', 'Customization'
) NOT NULL;

-- Update Benefit limitType ENUM
ALTER TABLE Benefit MODIFY COLUMN limitType ENUM(
  'boolean', 'counter', 'rate', 'value', 
  'quota', 'tier', 'timebound', 'priority'
) NOT NULL;

-- Update PackageBenefit limitType ENUM
ALTER TABLE PackageBenefit MODIFY COLUMN limitType ENUM(
  'boolean', 'counter', 'rate', 'value', 
  'quota', 'tier', 'timebound', 'priority'
) NOT NULL;
```

---

## 💡 Best Practices

1. **Choose the Right Limit Type:**
   - Use `boolean` for simple yes/no features
   - Use `counter` for quantity-based limits
   - Use `rate` for percentage discounts
   - Use `quota` for resource consumption
   - Use `tier` for bundled feature sets
   - Use `priority` for queue management

2. **Category Selection:**
   - Match category to benefit purpose
   - Use standard categories when possible
   - Custom categories for unique features

3. **Value Structure:**
   - Always include required fields
   - Add optional fields for flexibility
   - Document custom fields clearly

4. **Testing:**
   - Test reset periods thoroughly
   - Verify tier inheritance
   - Confirm quota enforcement
   - Validate time window logic

---

## 📊 Coverage Analysis

### ✅ **Well Covered Areas:**
- Core services (Meal, Delivery, Laundry, Service)
- Financial benefits
- Basic support features
- Seller marketplace features

### ✨ **Now Added:**
- Inventory management
- Communication quotas
- Integration capabilities
- Security features
- Compliance tools
- Training resources
- Branding options
- Data management
- Performance tiers
- Advanced customization
- Priority queuing
- Resource quotas
- Time-restricted access
- Tiered membership

### 🎯 **System Now Covers:**
- ✅ All service types
- ✅ All user roles (customers, sellers, service providers)
- ✅ Technical features (API, integrations)
- ✅ Business features (analytics, marketing)
- ✅ Operational features (inventory, compliance)
- ✅ Premium features (priority, tiers)
- ✅ Time-based restrictions
- ✅ Resource management

---

## 🎉 Summary

**Categories Expanded:** 10 → 21 (+11 new)  
**Limit Types Expanded:** 4 → 8 (+4 new)  
**Total Possible Combinations:** 168 unique benefit types

The system now comprehensively covers **all aspects** of your multi-service platform!
