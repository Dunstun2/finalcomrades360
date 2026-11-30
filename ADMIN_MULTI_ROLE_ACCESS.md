# Admin Multi-Role Dashboard Access

## Overview
Admins and superadmins can now access their own dashboards as any role (seller, marketer, delivery agent, etc.) without bypassing into other users' accounts. This is legitimate multi-role access for testing and administrative purposes, **not user impersonation**.

## Key Distinction

### ✅ Multi-Role Access (What This Is)
- Admin accesses **their own account's** seller dashboard
- Admin accesses **their own account's** marketer dashboard
- Admin tests features as different roles using their own data
- All actions are performed as the admin themselves
- Full audit trail shows admin's identity

### ❌ User Impersonation (What This Is NOT)
- Admin logging into another user's account
- Admin viewing another user's private data
- Admin acting as a specific customer/seller
- Bypassing authentication to access other accounts

## How It Works

### Backend Changes

#### 1. `switchRole` Controller Update
**File**: `backend/modules/users/controllers/controller.js`

**Previous Behavior:**
- Only superadmins could switch roles
- Only to predefined common roles

**New Behavior:**
```javascript
// Check if user is admin or superadmin
const isAdmin = User.isSuperAdmin(user) || user.role === 'admin' || 
                (Array.isArray(user.roles) && (user.roles.includes('admin') || user.roles.includes('superadmin')));

if (isAdmin) {
  // Automatically add the role to their roles array
  if (!currentRoles.includes(normalizedTarget)) {
    currentRoles = [...currentRoles, normalizedTarget];
    user.roles = currentRoles;
    console.log(`[switchRole] Admin ${user.email} granted ${normalizedTarget} role for dashboard access`);
  }
}
```

**What Happens:**
1. Admin clicks to switch to "Seller" role
2. Backend checks: Is this user an admin? ✓
3. Backend adds 'seller' to admin's roles array (if not present)
4. Sets activeRole = 'seller'
5. Admin can now access seller dashboard with their own seller data

#### 2. Role Validation
```javascript
// Regular users can only switch between their approved roles
const userRoles = Array.isArray(user.roles) ? user.roles : [user.role || 'customer'];
if (!userRoles.includes(targetRole)) {
  return res.status(403).json({ 
    message: 'You can only switch to roles you have been approved for.' 
  });
}
```

**Security:**
- Admins: Can switch to any valid role (automatically granted)
- Regular users: Can only switch between roles they've been approved for
- No one can bypass into other accounts

### Frontend Changes

#### 1. RoleSwitcher Component
**File**: `frontend/src/shared/components/RoleSwitcher.jsx`

**Available Roles for Admins:**
```javascript
const availableRoles = isAdmin
  ? allAvailableRoles.filter(r => [
      'superadmin', 
      'seller', 
      'marketer', 
      'delivery_agent', 
      'ops_manager', 
      'logistics_manager', 
      'finance_manager', 
      'service_provider'
    ].includes(r.value))
  : allAvailableRoles.filter(role => 
      normalizedUserRoles.includes(role.value) && 
      role.value !== 'customer'
    );
```

**UI Updates:**
- Admins see all available role options
- Regular multi-role users see only their approved roles
- Footer text adapts: "You retain all admin privileges" vs "Your approved roles"
- Header shows "Admin Access" for admins, "Multi-Role Access" for others

## Use Cases

### 1. Testing as Seller
```
Admin → Switch to Seller → Access seller dashboard → Test product creation
```
**Result:** Admin creates products on their own seller account, not someone else's

### 2. Testing as Marketer
```
Admin → Switch to Marketer → Access marketing dashboard → Test campaigns
```
**Result:** Admin creates campaigns on their own marketer account

### 3. Testing Order Flow
```
Admin → Switch to Delivery Agent → Test delivery assignments
```
**Result:** Admin sees their own delivery agent view, not other agents' data

## Benefits

### For Development & Testing
- ✅ Quickly test features without creating multiple accounts
- ✅ Experience the platform from different role perspectives
- ✅ Debug role-specific issues easily
- ✅ No need to log out and log back in with different accounts

### For Administration
- ✅ Understand seller/marketer workflows firsthand
- ✅ Provide better support by experiencing what users see
- ✅ Test configurations before rolling out to users
- ✅ Maintain single admin account with full access

### For Security
- ✅ No account bypassing - admin stays as themselves
- ✅ Full audit trail with admin's identity
- ✅ Clear separation from user impersonation feature
- ✅ Regular users still restricted to approved roles

## Database Structure

### User Model Fields
```javascript
{
  id: 1,
  email: 'admin@comrades360.com',
  role: 'superadmin',           // Primary role
  roles: [                       // All roles (auto-expanded for admins)
    'superadmin',
    'seller',                    // Added when admin switches to seller
    'marketer',                  // Added when admin switches to marketer
    'delivery_agent'             // Added when admin switches to delivery agent
  ],
  activeRole: 'seller',          // Currently viewing as
  effectiveRole: 'seller'        // Computed: activeRole || role
}
```

### Migration Path
No migration needed! The system:
1. Checks existing `roles` array
2. Adds new role if not present
3. Saves automatically
4. Works with existing data

## API Endpoints

### Switch Role
```http
POST /api/users/switch-role
Authorization: Bearer <token>
Content-Type: application/json

{
  "targetRole": "seller"
}
```

**Response:**
```json
{
  "message": "Switched to seller role. You retain all admin privileges.",
  "user": { /* updated user object */ },
  "activeRole": "seller",
  "effectiveRole": "seller"
}
```

**Permissions:**
- Admins: Can switch to any valid role
- Regular users: Can switch only to roles in their `roles` array
- Guests: Cannot switch roles

## Frontend Integration

### Role-Based Routing
```javascript
// App.jsx or ProtectedRoute
const effectiveRole = user?.activeRole || user?.role || 'customer';

// Route protection checks effectiveRole
<Route path="/seller/*" element={<ProtectedRoute role="seller" />} />
```

### Navigation Paths
```javascript
const roleConfig = {
  superadmin: '/dashboard',
  seller: '/seller',
  marketer: '/marketing',
  delivery_agent: '/delivery',
  ops_manager: '/ops',
  logistics_manager: '/logistics',
  finance_manager: '/finance',
  service_provider: '/dashboard/service-provider'
};
```

## Security Considerations

### What This Feature Does NOT Do
❌ Access other users' private data  
❌ Bypass authentication  
❌ Allow privilege escalation for non-admins  
❌ Modify other users' accounts  
❌ Share sessions between users  

### What This Feature DOES Do
✅ Allow admins to view their own dashboards as different roles  
✅ Maintain full audit trail of admin actions  
✅ Restrict regular users to approved roles only  
✅ Keep admin privileges intact regardless of active role  
✅ Automatically expand admin's roles array for access  

## Comparison: Multi-Role vs Impersonation

| Feature | Multi-Role Access | User Impersonation |
|---------|------------------|-------------------|
| **Who's logged in** | Admin (themselves) | Admin as other user |
| **Whose data** | Admin's own data | Other user's data |
| **Actions logged as** | Admin's ID | Other user's ID (with admin note) |
| **Use case** | Test features, admin tasks | Support, debugging specific user issues |
| **Security risk** | Low (own account) | High (access to user data) |
| **Audit trail** | Admin ID always | User ID + admin impersonation flag |
| **This feature** | ✓ Implemented | Separate feature (if needed) |

## Testing

### Test Scenario 1: Admin Switches to Seller
```
1. Login as admin@example.com
2. Click Role Switcher → Seller
3. Verify navigation to /seller
4. Create a product
5. Check product owner: Should be admin@example.com
6. Switch back to Admin
7. Verify roles array includes 'seller'
```

### Test Scenario 2: Regular User Multi-Role
```
1. Login as user with ['seller', 'marketer'] roles
2. Click Role Switcher → Shows only Seller and Marketer
3. Switch between roles
4. Try to access /delivery → Should be blocked
5. Cannot see admin roles in switcher
```

### Test Scenario 3: Single-Role User
```
1. Login as user with only ['customer'] role
2. Role Switcher should not appear
3. Cannot access role switching API
```

## Future Enhancements

### Potential Additions
- **Role-specific onboarding**: Prompt admin to complete profile for each role
- **Quick role templates**: Pre-fill seller/marketer profiles for testing
- **Role usage analytics**: Track which roles admins use most
- **Temporary role grants**: Time-limited role access for specific testing

### Not Recommended
- ❌ Allowing regular users to self-assign roles (security risk)
- ❌ Exposing this as a public feature (admin-only by design)
- ❌ Removing role validation (keep security tight)

---

**Documentation Version**: 1.0  
**Last Updated**: October 26, 2026  
**Status**: ✅ Implemented and Ready for Testing
