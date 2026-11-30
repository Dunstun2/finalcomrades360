# FastFood Worker Dashboard Access Guide

## Overview
Workers assigned to fastfood items can access their Worker Dashboard to manage orders, accept new orders, mark items as packed, and toggle item availability. Workers can be regular customers who also work in a kitchen.

## How Workers Access Their Dashboard

### For Customers Who Are Assigned as Workers:

#### Method 1: Via User Menu (Desktop)
1. Login to your account (as a customer)
2. Click on your name in the top-right corner ("Hi, [Name]")
3. In the dropdown menu, look for:
   ```
   👨‍🍳 Kitchen Worker
   ```
4. Click to access your Worker Dashboard

#### Method 2: Direct URL
Navigate to: `https://yourdomain.com/worker/dashboard`

#### Method 3: From Account Page
1. Go to "My Account"
2. Look for "Worker Dashboard" section
3. Click "Access Dashboard" button

## Worker Dashboard Features

### Dashboard Sections:

#### 1. Assigned FastFood Items
- View all fastfood items you're managing
- See current availability status
- Quick toggle to mark items as available/sold out

#### 2. Order Management Tabs
- **Pending Orders** - New orders awaiting acceptance
- **Accepted Orders** - Orders you've accepted and are preparing
- **Packed Orders** - Orders ready for delivery pickup
- **All Orders** - Complete order history

#### 3. Actions You Can Perform
- ✅ **Accept Orders** - Confirm you'll prepare the order
- 📦 **Mark as Packed** - Indicate order is ready for pickup
- 🔄 **Toggle Availability** - Set items as available/sold out
- 👁️ **View Order Details** - See customer info, delivery address, payment status

## User Role System

### Multi-Role Support
Workers are assigned the `fastfood_worker` role in addition to their existing roles:
- Customer + Worker ✅
- Seller + Worker ✅
- Delivery Agent + Worker ✅

### Role Assignment (Automatic)
When a seller assigns you as a worker:
1. ✅ `fastfood_worker` role is automatically added to your account
2. ✅ You receive a welcome notification
3. ✅ "Kitchen Worker" link appears in your user menu
4. ✅ You can access `/worker/dashboard`

### For New Workers (No Account)
If you don't have an account when assigned:
1. ✅ Account is created automatically
2. ✅ Credentials sent via SMS/WhatsApp/Email:
   - Login URL
   - Phone number (username)
   - Initial password (last 6 digits of phone)
3. ⚠️ **Change your password after first login**

## Navigation Location

### Desktop Header (User Dropdown)
```
┌─ Hi, John ▼ ────────────────┐
│ john@example.com            │
├─────────────────────────────┤
│ 👤 My Account               │
│ 🛒 My Orders                │
│                             │
│ 👨‍🍳 Kitchen Worker          │  ← NEW! Highlighted in green
│                             │
│ 🏪 Seller Panel (if seller) │
│ 🚚 Delivery App (if agent)  │
│                             │
│ 🚪 Logout                   │
└─────────────────────────────┘
```

### Visual Indicators
- **Green background** - Easy to spot
- **Green left border** - Stands out
- **Chef emoji** (👨‍🍳) - Clear icon
- **"Kitchen Worker"** label - Self-explanatory

## First-Time Access

### What Happens When You're First Assigned:

#### 1. You Receive Notifications:
**In-App Notification:**
```
🍕 Welcome to FastFood Team!
You've been assigned to manage [Meal Name].
Login to view your dashboard.
```

**SMS/WhatsApp (for new accounts):**
```
🍕 Welcome to the Kitchen Team!
You've been added as a worker for Bhajia.

📱 Login: https://comrades360.shop/login
👤 Phone: +254712345678
🔑 Password: 345678

Please change your password after first login.
```

#### 2. Navigation Link Appears:
- ✅ "Kitchen Worker" link shows in your user menu
- ✅ Only visible to users with `fastfood_worker` role
- ✅ Automatically appears after assignment

#### 3. Access Dashboard:
- Click "Kitchen Worker" in menu
- Or navigate to `/worker/dashboard`
- See your assigned fastfood items
- Start managing orders

## Worker Dashboard UI

### Empty State (No Assignments):
```
┌────────────────────────────────────┐
│          🍴 Utensils Icon          │
│                                    │
│   No FastFood Items Assigned       │
│                                    │
│   You do not currently have any    │
│   fastfood meals assigned to your  │
│   account. Please ask the kitchen  │
│   owner or vendor to assign meals. │
└────────────────────────────────────┘
```

### With Assignments:
```
┌─ Kitchen Worker Dashboard ─────────────────────┐
│                                                 │
│  Assigned Items:                                │
│  ┌─────────────────────────────────────────┐   │
│  │ 🍔 Bhajia (KES 100)                     │   │
│  │ Status: ✅ Available                     │   │
│  │ [Toggle Availability]                    │   │
│  └─────────────────────────────────────────┘   │
│                                                 │
│  Orders:                                        │
│  [Pending] [Accepted] [Packed] [All]           │
│                                                 │
│  ┌─────────────────────────────────────────┐   │
│  │ Order #12345 - KES 200                  │   │
│  │ Customer: John Doe                       │   │
│  │ Items: 2x Bhajia                        │   │
│  │ [Accept Order] [View Details]           │   │
│  └─────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
```

## Permissions

### What Workers Can Do:
- ✅ View orders for assigned fastfood items
- ✅ Accept incoming orders
- ✅ Mark orders as packed/ready
- ✅ Toggle item availability (In Stock / Sold Out)
- ✅ View customer details for orders
- ✅ See order history

### What Workers CANNOT Do:
- ❌ Create new fastfood items
- ❌ Edit fastfood prices or descriptions
- ❌ Delete fastfood items
- ❌ Assign other workers
- ❌ Access seller financials
- ❌ Cancel orders (requires seller)

## Troubleshooting

### "Kitchen Worker" Link Not Showing?

**Possible Reasons:**
1. You haven't been assigned to any fastfood items yet
   - **Solution:** Ask the seller/kitchen owner to assign you

2. Your role hasn't been updated
   - **Solution:** Logout and login again to refresh roles

3. Browser cache issue
   - **Solution:** Hard refresh (Ctrl+Shift+R or Cmd+Shift+R)

### Can't Access Dashboard (403 Error)?

**Check:**
1. ✅ You have `fastfood_worker` role in your account
2. ✅ You're logged in
3. ✅ Your account is active (not suspended)

**Solution:**
- Contact the seller who assigned you
- They can verify your assignment in `/seller/workers`

### Assigned But No Orders Showing?

**Possible Reasons:**
1. No orders have been placed yet
2. Orders are for a different fastfood item
3. All orders have been completed

**Check:**
- Select the correct fastfood from your assignments
- Try the "All Orders" tab
- Verify with seller that the fastfood is active and visible

## For Sellers: How to Assign Workers

### Quick Guide:
1. Go to Seller Dashboard → Workers
2. Click "Add Worker"
3. **Option A:** Search existing user
   - Check "🔍 Assign an existing system user as worker"
   - Search by name, email, or phone
   - Select user
   - User automatically gets `fastfood_worker` role
   
4. **Option B:** Create new worker
   - Leave checkbox unchecked
   - Enter name, phone, email
   - New account created with credentials sent

5. Select fastfood item to assign
6. Set notification preferences
7. Click "Assign Worker"

## Security & Privacy

### Account Security:
- Workers use their regular customer credentials
- No separate login needed
- Role-based access control
- Workers only see their assigned items

### Data Privacy:
- Workers see customer names and addresses (for delivery)
- Payment details are hidden
- Order history limited to their assigned items
- Cannot access other sellers' data

### Credential Management:
- **New workers:** Initial password is last 6 digits of phone
- ⚠️ **MUST change password** after first login
- Use strong password for account security
- Two-factor authentication recommended

## Best Practices

### For Workers:
1. ✅ Check dashboard regularly for new orders
2. ✅ Accept orders promptly
3. ✅ Mark as packed when ready
4. ✅ Update availability if items run out
5. ✅ Keep phone notifications enabled
6. ✅ Change default password immediately

### For Sellers:
1. ✅ Assign workers to specific items (not all items)
2. ✅ Enable multiple notification channels
3. ✅ Verify worker phone numbers are correct
4. ✅ Train workers on dashboard usage
5. ✅ Monitor worker activity
6. ✅ Remove inactive workers

## Mobile Access

### Mobile Navigation:
Workers can access their dashboard on mobile devices:

1. **Via Bottom Navigation** (if implemented in your mobile layout)
2. **Via User Menu** in mobile header
3. **Direct URL** in mobile browser

### Mobile-Friendly Features:
- ✅ Responsive design
- ✅ Touch-friendly buttons
- ✅ Swipe gestures (if implemented)
- ✅ Push notifications
- ✅ SMS/WhatsApp alerts

## Implementation Details

### Frontend:
- **Route:** `/worker/dashboard`
- **Component:** `WorkerDashboard.jsx`
- **Required Role:** `fastfood_worker`, `admin`, or `super_admin`
- **Navigation:** `Navbar.jsx` - User dropdown menu

### Backend:
- **API Endpoints:**
  - `GET /api/fast-food/worker/dashboard` - Get assigned items
  - `GET /api/fast-food/worker/orders` - Get orders by status
  - `POST /api/fast-food/worker/orders/:id/accept` - Accept order
  - `POST /api/fast-food/worker/orders/:id/packed` - Mark packed
  - `PATCH /api/fast-food/worker/:id/availability` - Toggle availability

### Role Assignment:
- **Automatic** when worker is assigned
- **Multi-role** support (customer + worker)
- **Persistent** across sessions
- **Stored** in `User.roles` array

## Support

### Need Help?
1. Check this documentation first
2. Contact your seller/kitchen owner
3. Reach out to platform support
4. Email: support@comrades360.shop

### Report Issues:
- Dashboard not loading
- Orders not showing
- Cannot accept/pack orders
- Notifications not working

## Changelog

### v1.0.0 (Current)
- ✅ Worker dashboard implemented
- ✅ Multi-role support
- ✅ Automatic role assignment
- ✅ User menu navigation link
- ✅ Existing user assignment
- ✅ New user creation
- ✅ Credential distribution
- ✅ Order management
- ✅ Availability toggle

### Planned Features:
- 📱 Native mobile app
- 🔔 Push notifications
- 📊 Worker analytics
- 💬 In-app chat with customers
- 📸 Photo upload for completed orders
- ⭐ Customer ratings for workers
