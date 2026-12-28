# 🏗️ Component Architecture - Unified Seller Management

## 📐 System Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    BROWSER CLIENT                        │
│  ┌────────────────────────────────────────────────────┐ │
│  │  React Application (Frontend)                      │ │
│  │  ├─ Routes (React Router)                          │ │
│  │  ├─ Pages (EnhancedSellerManagement)               │ │
│  │  ├─ Components (AdvancedSellersTable)              │ │
│  │  └─ API Services (adminApi.*)                      │ │
│  └────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
                            ↕ HTTPS/JSON
┌─────────────────────────────────────────────────────────┐
│                   EXPRESS SERVER (Backend)               │
│  ┌────────────────────────────────────────────────────┐ │
│  │  API Layer                                         │ │
│  │  ├─ Routes (/api/admin/sellers/*)                 │ │
│  │  ├─ Middleware (auth, validation)                 │ │
│  │  ├─ Controllers (sellerManagement)                │ │
│  │  └─ Models (Sequelize ORM)                        │ │
│  └────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
                            ↕ SQL
┌─────────────────────────────────────────────────────────┐
│                    MySQL DATABASE                        │
│  ┌────────────────────────────────────────────────────┐ │
│  │  Tables                                            │ │
│  │  ├─ users (existing seller data)                  │ │
│  │  ├─ seller_profiles (new: 50+ metrics)            │ │
│  │  ├─ seller_payouts (new: payout history)          │ │
│  │  └─ seller_performance_logs (new: tracking)       │ │
│  └────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

---

## 🗂️ Frontend Component Tree

```
App (Root)
│
├── Router
│   │
│   ├── AdminRoutes
│   │   │
│   │   └── UserManagementRoutes
│   │       │
│   │       ├── /dashboard/sellers-advanced  ← NEW ROUTE
│   │       │   │
│   │       │   └── EnhancedSellerManagement (Page)
│   │       │       │
│   │       │       └── AdvancedSellersTable (Main Component)
│   │       │           │
│   │       │           ├── Analytics Section
│   │       │           │   └── StatCard × 4
│   │       │           │       ├─ Total Sellers
│   │       │           │       ├─ Active Sellers
│   │       │           │       ├─ Verified Sellers
│   │       │           │       └─ Suspended Sellers
│   │       │           │
│   │       │           ├── Filters Section
│   │       │           │   ├─ Search Input
│   │       │           │   ├─ Status Dropdown
│   │       │           │   └─ Verification Dropdown
│   │       │           │
│   │       │           ├── Table Section
│   │       │           │   ├─ Table Header
│   │       │           │   │   ├─ SortableHeader (Seller Name)
│   │       │           │   │   ├─ SortableHeader (Sales)
│   │       │           │   │   └─ Static Headers × 5
│   │       │           │   │
│   │       │           │   └─ Table Body
│   │       │           │       └─ For each seller:
│   │       │           │           ├─ SellerRow (Main)
│   │       │           │           │   ├─ Seller Info Cell
│   │       │           │           │   ├─ Business Cell
│   │       │           │           │   ├─ Contact Cell
│   │       │           │           │   ├─ Type Badges Cell
│   │       │           │           │   │   ├─ TypeBadge (Food)
│   │       │           │           │   │   ├─ TypeBadge (Products)
│   │       │           │           │   │   └─ TypeBadge (Services)
│   │       │           │           │   ├─ StatusBadge Cell
│   │       │           │           │   ├─ Sales Cell
│   │       │           │           │   └─ Actions Cell
│   │       │           │           │       ├─ Expand Button (▶️/▼)
│   │       │           │           │       ├─ Verify Button (⭐)
│   │       │           │           │       └─ Suspend Button (🚫)
│   │       │           │           │
│   │       │           │           └─ ExpandedRow (if expanded)
│   │       │           │               │
│   │       │           │               └─ ExpandedSellerDetails
│   │       │           │                   │
│   │       │           │                   ├─ Tab Navigation
│   │       │           │                   │   ├─ Overview Tab Button
│   │       │           │                   │   ├─ Sales Tab Button
│   │       │           │                   │   ├─ Products Tab Button
│   │       │           │                   │   └─ Orders Tab Button
│   │       │           │                   │
│   │       │           │                   └─ Tab Content
│   │       │           │                       │
│   │       │           │                       ├─ OverviewContent
│   │       │           │                       │   ├─ MetricCard × 4
│   │       │           │                       │   ├─ Contact Section
│   │       │           │                       │   ├─ Business Section
│   │       │           │                       │   └─ Status Section
│   │       │           │                       │
│   │       │           │                       ├─ SalesContent
│   │       │           │                       │   ├─ Sales Cards × 3
│   │       │           │                       │   └─ Financial Summary
│   │       │           │                       │
│   │       │           │                       ├─ ProductsContent
│   │       │           │                       │   ├─ Product Stats
│   │       │           │                       │   └─ Products List
│   │       │           │                       │
│   │       │           │                       └─ OrdersContent
│   │       │           │                           └─ Orders List
│   │       │           │
│   │       │           └── Pagination Section
│   │       │               ├─ Previous Button
│   │       │               ├─ Page Info
│   │       │               └─ Next Button
│   │       │
│   │       └── /dashboard/sellers/:tab  ← EXISTING ROUTE
│   │           │
│   │           └── SellerManagement (Page)
│   │               │
│   │               ├── Tab Navigation
│   │               │   ├─ All Sellers Tab
│   │               │   ├─ Earning Verification Tab
│   │               │   └─ Advanced Dashboard Tab ← NEW TAB
│   │               │       │
│   │               │       └─ Renders: EnhancedSellerManagement
│   │               │
│   │               └── Tab Content
│   │
│   └── [Other Routes...]
│
└── [Global Components: Toast, Modals, etc.]
```

---

## 🔧 Component Breakdown

### 1. **EnhancedSellerManagement** (Page Component)
**Location:** `frontend/src/modules/admin/pages/EnhancedSellerManagement.jsx`

```jsx
Purpose: Wrapper page component
Responsibilities:
  - Render page header
  - Render AdvancedSellersTable
Complexity: Low (simple wrapper)
State: None (removed tabs)
Props: None
```

**Before/After:**
```diff
- Had tab state (all-sellers vs analytics)
- Rendered SellerAnalyticsDashboard separately
+ Now just wraps AdvancedSellersTable
+ Single unified view
```

---

### 2. **AdvancedSellersTable** (Main Component)
**Location:** `frontend/src/modules/admin/components/AdvancedSellersTable.jsx`

```jsx
Purpose: Unified seller management interface
Responsibilities:
  - Fetch sellers data
  - Fetch analytics data
  - Handle filtering & sorting
  - Handle pagination
  - Manage expansion state
  - Handle verify/suspend actions
Complexity: High (main orchestrator)
State:
  - sellers: array
  - analytics: object
  - filters: object (search, status, verified, page, sort)
  - pagination: object
  - expandedSeller: number|null
  - expandedTab: string
  - sellerDetails: object|null
  - loading/detailsLoading: boolean
Props: None
```

**Key Functions:**
```javascript
loadSellers()           → Fetches filtered/sorted seller list
loadAnalytics()         → Fetches platform analytics
loadSellerDetails(id)   → Fetches full details for expanded seller
handleExpandSeller(id)  → Toggles row expansion
handleVerifySeller(id)  → Verify/unverify action
handleSuspendSeller(id) → Suspend/unsuspend action
handleSearch(value)     → Updates search filter
handleFilterChange()    → Updates status/verified filter
handleSort(field)       → Changes sort field/order
```

---

### 3. **ExpandedSellerDetails** (Detail Component)
**Location:** Inline in `AdvancedSellersTable.jsx`

```jsx
Purpose: Render tabbed seller details inline
Responsibilities:
  - Render tab navigation
  - Switch between detail tabs
  - Load additional data (products when needed)
Complexity: Medium
State:
  - products: array (lazy loaded)
  - productsLoading: boolean
Props:
  - seller: object
  - metrics: object
  - recentOrders: array
  - activeTab: string
  - onTabChange: function
  - sellerId: number
```

**Tab Components:**
- **OverviewContent** → Contact, business, status
- **SalesContent** → Revenue, financials
- **ProductsContent** → Products list & stats
- **OrdersContent** → Recent orders

---

### 4. **Helper Components** (UI Elements)

#### StatCard
```jsx
Purpose: Display analytics stat
Props: icon, label, value, color, subtitle
Used in: Analytics section (4 cards)
```

#### MetricCard
```jsx
Purpose: Display metric in expanded view
Props: icon, label, value, color
Used in: Overview tab (4 cards)
```

#### SortableHeader
```jsx
Purpose: Table header with sort functionality
Props: label, field, current, order, onSort, align
Used in: Table headers (Seller, Sales)
```

#### StatusBadge
```jsx
Purpose: Show seller status (Active/Suspended/Inactive)
Props: active, suspended
Used in: Seller row status cell
```

#### TypeBadge
```jsx
Purpose: Show business type icon
Props: label, color
Used in: Seller row type cell (food/products/services)
```

#### InfoRow
```jsx
Purpose: Display label-value pair
Props: label, value
Used in: Overview sections
```

---

## 🔄 Data Flow

### 1. Initial Load Flow
```
User accesses page
  ↓
EnhancedSellerManagement mounts
  ↓
AdvancedSellersTable mounts
  ↓
useEffect triggers
  ↓
├─ loadSellers() ────────────→ GET /api/admin/sellers/all
│   ↓                              ↓
│   Sets: sellers[], pagination   Returns: {sellers, pagination}
│
└─ loadAnalytics() ──────────→ GET /api/admin/sellers/analytics/overview
    ↓                              ↓
    Sets: analytics{}             Returns: {totalSellers, activeSellers, ...}
    ↓
Component renders with data
```

### 2. Filter/Sort Flow
```
User types in search box / changes filter
  ↓
handleSearch() / handleFilterChange() / handleSort()
  ↓
Updates filters state
  ↓
useEffect detects filters change
  ↓
loadSellers() with new filters
  ↓
GET /api/admin/sellers/all?search=...&status=...&sortBy=...
  ↓
Backend queries with filters
  ↓
Returns filtered/sorted results
  ↓
Component re-renders with new data
```

### 3. Expand Seller Flow
```
User clicks ▶️ button
  ↓
handleExpandSeller(sellerId)
  ↓
If already expanded → Collapse (set null)
If new → Expand:
  ├─ Set expandedSeller = sellerId
  ├─ Set expandedTab = 'overview'
  └─ loadSellerDetails(sellerId)
      ↓
      GET /api/admin/sellers/:id
      ↓
      Returns: {seller, metrics, recentOrders}
      ↓
      Sets: sellerDetails{}
      ↓
      ExpandedRow renders with ExpandedSellerDetails
      ↓
      OverviewContent displays by default
```

### 4. Tab Switch Flow (Within Expansion)
```
User clicks "Products" tab
  ↓
onTabChange('products')
  ↓
Sets: expandedTab = 'products'
  ↓
useEffect in ExpandedSellerDetails detects tab change
  ↓
If products tab && no products loaded:
  ├─ loadProducts()
  │   ↓
  │   GET /api/admin/sellers/:id/products
  │   ↓
  │   Returns: {products[]}
  │   ↓
  │   Sets: products[]
  └─ ProductsContent renders with data
```

### 5. Action Flow (Verify/Suspend)
```
User clicks ⭐ Verify button
  ↓
handleVerifySeller(sellerId, verify=true)
  ↓
Confirmation prompt → User confirms
  ↓
POST /api/admin/sellers/:id/verify
  ↓
Backend updates user.isVerified = true
  ↓
Returns: success
  ↓
loadSellers() → Refresh list
  ↓
Seller row updates with ⭐ badge
```

---

## 🗄️ Backend Architecture

### API Routes
**Location:** `backend/modules/sellers/routes/sellerManagement.routes.js`

```javascript
Router: /api/admin/sellers

├─ GET    /all                       → getAllSellers
├─ GET    /:id                       → getSellerDetails
├─ GET    /:id/products              → getSellerProducts
├─ GET    /:id/orders                → getSellerOrders
├─ GET    /:id/transactions          → getSellerTransactions
├─ POST   /:id/suspend               → suspendSellerAccount
├─ POST   /:id/verify                → verifySellerAccount
└─ GET    /analytics/overview        → getSellerAnalytics

Middleware: requireAuth + requireAdmin
```

### Controller Functions
**Location:** `backend/modules/sellers/controllers/sellerManagement.controller.js`

```javascript
1. getAllSellers(req, res)
   - Query params: search, status, verified, page, limit, sortBy, sortOrder
   - Joins: User table (for seller data)
   - Returns: {sellers[], pagination{}}

2. getSellerDetails(req, res)
   - Params: sellerId
   - Fetches: User + SellerProfile + recent orders
   - Returns: {seller{}, metrics{}, recentOrders[]}

3. getSellerProducts(req, res)
   - Params: sellerId
   - Query: Product table where sellerId = :id
   - Returns: {products[]}

4. getSellerOrders(req, res)
   - Params: sellerId
   - Query: Order table where sellerId = :id
   - Returns: {orders[]}

5. getSellerTransactions(req, res)
   - Params: sellerId
   - Query: Transaction table where sellerId = :id
   - Returns: {transactions[]}

6. suspendSellerAccount(req, res)
   - Params: sellerId
   - Body: {suspend: boolean, reason: string}
   - Updates: user.isSellerSuspended, logs reason
   - Returns: {message, seller{}}

7. verifySellerAccount(req, res)
   - Params: sellerId
   - Body: {verified: boolean}
   - Updates: user.isVerified
   - Returns: {message, seller{}}

8. getSellerAnalytics(req, res)
   - Aggregates: COUNT sellers by status/verification
   - Returns: {totalSellers, activeSellers, verifiedSellers, suspendedSellers}
```

### Database Models
**Location:** `backend/modules/sellers/models/`

```javascript
1. SellerProfile (seller_profiles table)
   Fields: 50+ metrics
   - sellerId (FK to users.id)
   - totalSales, totalOrders, totalProducts
   - averageRating, totalReviews
   - responseTime, fulfillmentTime
   - cancellationRate, disputeCount
   - lastOrderAt, lastPayoutAt
   - accountStatus, verificationStatus
   - ... (many more)

2. SellerPayout (seller_payouts table)
   Fields: Payout history
   - sellerId (FK)
   - amount, currency, status
   - requestedAt, processedAt
   - method, reference

3. SellerPerformanceLog (seller_performance_logs table)
   Fields: Daily/weekly snapshots
   - sellerId (FK)
   - date, salesVolume, orderCount
   - averageOrderValue, conversionRate
   - ... (tracking over time)
```

---

## 🔐 Security Layer

```
Request Flow with Security:

User Request
  ↓
├─ HTTPS (SSL/TLS)
│   ↓
├─ CORS Middleware
│   ↓
├─ Body Parser
│   ↓
├─ requireAuth Middleware
│   ├─ Checks JWT token
│   ├─ Validates token signature
│   └─ Attaches user to req.user
│       ↓
│       ├─ requireAdmin Middleware
│       │   ├─ Checks req.user.role === 'admin'
│       │   └─ Rejects if not admin
│       │       ↓
│       │       ├─ Controller Function
│       │       │   ├─ Input Validation
│       │       │   ├─ Database Query (parameterized)
│       │       │   ├─ Business Logic
│       │       │   └─ Response
│       │       │
│       │       └─ Error Handler Middleware
│       │           ├─ Logs error
│       │           └─ Returns safe error message
│       │
│       └─ Sensitive Actions (suspend)
│           └─ Additional password confirmation
```

---

## 📊 State Management Diagram

```
AdvancedSellersTable Component State:

┌─────────────────────────────────────────────┐
│  Component State                            │
├─────────────────────────────────────────────┤
│  sellers: []           ← Seller list        │
│  analytics: {}         ← Platform stats     │
│  filters: {            ← User filters       │
│    search: "",                              │
│    status: "",                              │
│    verified: "",                            │
│    page: 1,                                 │
│    sortBy: "createdAt",                     │
│    sortOrder: "DESC"                        │
│  }                                          │
│  pagination: {}        ← Page info          │
│  expandedSeller: null  ← Currently expanded │
│  expandedTab: "..."    ← Active detail tab  │
│  sellerDetails: {}     ← Expanded data      │
│  loading: false        ← Load state         │
│  detailsLoading: false ← Detail load state  │
└─────────────────────────────────────────────┘
         ↓ Derives
┌─────────────────────────────────────────────┐
│  Rendered UI                                │
├─────────────────────────────────────────────┤
│  Analytics Cards (from analytics)           │
│  Filter Inputs (from filters)               │
│  Seller Rows (from sellers)                 │
│    ├─ Normal rows                           │
│    └─ Expanded row (if expandedSeller)      │
│        └─ Detail tabs (from sellerDetails)  │
│  Pagination Controls (from pagination)      │
└─────────────────────────────────────────────┘
```

---

## 🎨 Styling Architecture

```
Styling Approach: TailwindCSS (Utility-First)

Component Hierarchy with Styling:

<AdvancedSellersTable>
  className: "space-y-6"
  │
  ├─ <AnalyticsSection>
  │   className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
  │   │
  │   └─ <StatCard> × 4
  │       className: "card p-4 border-2 bg-{color}-50 text-{color}-600"
  │
  ├─ <FiltersSection>
  │   className: "card p-6"
  │   │
  │   └─ <Input> / <Select>
  │       className: "w-full px-4 py-2 border rounded-lg focus:ring-2"
  │
  ├─ <TableSection>
  │   className: "card overflow-hidden"
  │   │
  │   ├─ <thead>
  │   │   className: "bg-gray-50 text-gray-500 text-xs"
  │   │
  │   └─ <tbody>
  │       │
  │       └─ <SellerRow> × N
  │           className: "border-b hover:bg-orange-50"
  │           │
  │           └─ <ExpandedRow> (if expanded)
  │               className: "bg-gradient-to-r from-orange-50 to-pink-50"
  │               │
  │               └─ <ExpandedSellerDetails>
  │                   │
  │                   ├─ <TabNavigation>
  │                   │   className: "flex gap-2 border-b"
  │                   │   │
  │                   │   └─ <TabButton> × 4
  │                   │       className: "px-4 py-2 rounded-t-lg"
  │                   │       active: "bg-orange-500 text-white"
  │                   │       inactive: "bg-white text-gray-600"
  │                   │
  │                   └─ <TabContent>
  │                       className: "bg-white rounded-lg p-6"
  │
  └─ <PaginationSection>
      className: "p-4 border-t flex justify-between"
```

**Color Scheme:**
```css
Primary: Orange (#F97316) → Main brand color
Secondary: Pink (#EC4899) → Accent color
Success: Green (#10B981) → Active, verified, positive
Warning: Yellow (#F59E0B) → Pending, attention
Danger: Red (#EF4444) → Suspended, error
Info: Blue (#3B82F6) → Products, general info
Neutral: Gray (#6B7280) → Text, borders, backgrounds
```

---

## 🧩 Integration Points

### With Existing Systems

```
AdvancedSellersTable Integration:

├─ User Management System
│   └─ Uses existing User model
│       └─ Extends with SellerProfile model
│
├─ Product Management
│   └─ Fetches seller's products
│       └─ Displays in Products tab
│
├─ Order Management
│   └─ Fetches seller's orders
│       └─ Displays in Orders tab
│
├─ Authentication System
│   └─ Uses existing JWT tokens
│       └─ Requires admin role
│
├─ Transaction System
│   └─ Fetches seller transactions
│       └─ Shows financial history
│
└─ Notification System (future)
    └─ Could trigger notifications on verify/suspend
```

---

## 🚀 Performance Optimizations

### 1. **Lazy Loading**
```
Main Table: Loads 20 sellers (paginated)
Expansion: Loads details only when expanded
Products Tab: Loads products only when tab clicked
Orders Tab: Uses cached recent orders from initial load
```

### 2. **Memoization Opportunities** (Future)
```javascript
// Could be added:
const StatCard = React.memo(StatCard);
const SellerRow = React.memo(SellerRow);
const ExpandedSellerDetails = React.memo(ExpandedSellerDetails);
```

### 3. **Database Optimization**
```sql
Indexes created:
- seller_profiles.sellerId (FK index)
- seller_profiles.totalSales (for sorting)
- seller_payouts.sellerId (FK index)
- seller_performance_logs.sellerId (FK index)
```

---

## 🧪 Testing Architecture (Future)

```
Testing Strategy:

├─ Unit Tests
│   ├─ StatCard component rendering
│   ├─ Filter logic functions
│   ├─ Sort logic functions
│   └─ Helper component rendering
│
├─ Integration Tests
│   ├─ AdvancedSellersTable full flow
│   ├─ API service functions
│   ├─ Expansion/collapse logic
│   └─ Verify/suspend actions
│
├─ E2E Tests (Cypress/Playwright)
│   ├─ Login as admin
│   ├─ Navigate to sellers page
│   ├─ Search for seller
│   ├─ Expand seller details
│   ├─ Switch tabs
│   ├─ Verify seller
│   └─ Suspend seller
│
└─ Backend API Tests
    ├─ GET /api/admin/sellers/all
    ├─ GET /api/admin/sellers/:id
    ├─ POST /api/admin/sellers/:id/verify
    └─ POST /api/admin/sellers/:id/suspend
```

---

## 📦 Build Output

```
Production Build:

dist/
├─ index.html                                  0.92 kB
├─ assets/
│   ├─ style-BNVQSnwD.css                    293.25 kB (42.65 kB gzip)
│   ├─ AdvancedSellersTable-[hash].js          ~25 kB (included in chunks)
│   ├─ EnhancedSellerManagement-[hash].js       ~8 kB (included in chunks)
│   └─ [other chunks...]

Total Size: ~2.3 MB (minified + gzipped)
Load Time: <2s on average connection
```

---

## 🎯 Summary

This architecture provides:

✅ **Clear separation of concerns**
✅ **Scalable component structure**
✅ **Efficient data flow**
✅ **Security at multiple layers**
✅ **Performance optimizations**
✅ **Maintainable codebase**

**Key Principles Applied:**
- Component composition
- Single responsibility
- DRY (Don't Repeat Yourself)
- Progressive disclosure
- Lazy loading
- Secure by default

---

**Last Updated:** January 2025
**Architecture Version:** 1.0
**Status:** Production-Ready ✅
