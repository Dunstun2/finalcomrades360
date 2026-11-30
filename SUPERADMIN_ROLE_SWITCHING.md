# Superadmin Role Switching System

## Overview

The Superadmin Role Switching system allows superadmins to switch between different role contexts (seller, marketer, delivery agent, etc.) while maintaining their elevated privileges. This enables superadmins to:

- Test role-based dashboards from a user's perspective
- Experience the platform as different user types
- Debug role-specific issues without creating test accounts
- Maintain full superadmin access regardless of active role

## Architecture

### Backend Components

#### 1. User Model (`backend/modules/users/models/User.js`)

**New Field:**
- `activeRole` (STRING, nullable): Stores the current role context for superadmins

**New Methods:**
- `User.getEffectiveRole(user)`: Returns activeRole if set, otherwise returns primary role
- `User.isSuperAdmin(user)`: Checks if user is a superadmin
- `User.isSellerProfileComplete(user)`: Updated to bypass checks for superadmins

#### 2. API Endpoint (`backend/modules/users/routes/index.js`)

**Route:**
```
POST /users/switch-role
Middleware: auth, superAdminOnly
Body: { targetRole: string }
```

**Controller:** `switchRole` in `backend/modules/users/controllers/controller.js`

**Functionality:**
- Validates user is superadmin
- Validates target role is valid
- Sets `activeRole` field in database
- Returns updated user with `activeRole` and `effectiveRole`
- Creates audit notification

#### 3. Auth Middleware (`backend/middleware/auth.js`)

**Updated Functions:**
- `getEffectiveRole(user)`: Helper to get activeRole or fallback to role
- `checkRole()`: Respects activeRole, always allows superadmin bypass
- `marketerOnly()`: Uses effectiveRole for context
- `adminOrSeller()`: Uses effectiveRole for context
- `adminOrLogisticsOrSeller()`: Uses effectiveRole for context
- `checkSellerProfile()`: Uses effectiveRole for context

**Key Principle:**
Superadmins ALWAYS bypass restrictions, but activeRole provides dashboard context.

### Frontend Components

#### 1. AuthContext (`frontend/src/contexts/AuthContext.jsx`)

**New Function:**
```javascript
switchRole(targetRole): Promise<{ success, message, activeRole, effectiveRole }>
```

**User Object Structure:**
```javascript
{
  id: number,
  role: string,              // Primary role (always 'superadmin')
  roles: string[],           // Array of all roles
  activeRole: string | null, // Current switched role (null = default)
  effectiveRole: string,     // Computed: activeRole || role
  // ... other user fields
}
```

#### 2. RoleSwitcher Component (`frontend/src/shared/components/RoleSwitcher.jsx`)

**Features:**
- Dropdown UI with available roles
- Role icons and visual indicators
- Active role highlighting
- Loading states during switch
- Success/error feedback messages
- Only visible to superadmins

**Available Roles:**
- Superadmin (default admin view)
- Customer
- Seller
- Marketer
- Delivery Agent

**Location:** Integrated into main Navbar, appears after notifications

#### 3. Role Utilities (`frontend/src/utils/roleUtils.js`)

**Functions:**
```javascript
getEffectiveRole(user)           // Get current role context
isSuperAdmin(user)               // Check if superadmin
hasRole(user, role)              // Check role (respects activeRole)
isViewingAs(user, role)          // Check current viewing context
isAdmin(user)                    // Check if admin/superadmin
isSeller(user)                   // Check if seller
isMarketer(user)                 // Check if marketer
isDeliveryAgent(user)            // Check if delivery agent
getUserRoleDisplay(user)         // Get display info
canAccessDashboard(user, dash)   // Check dashboard access
```

## Usage Examples

### Backend - Checking Permissions

```javascript
// In a route handler
const { getEffectiveRole } = require('../../../middleware/auth');

router.get('/seller-only-data', auth, (req, res) => {
  const effectiveRole = getEffectiveRole(req.user);
  const isSuperAdmin = User.isSuperAdmin(req.user);
  
  // Superadmin always has access
  if (isSuperAdmin) {
    // User is viewing as seller, show seller-specific data
    return res.json({ data: '...', viewingAs: effectiveRole });
  }
  
  // Regular role check
  if (effectiveRole !== 'seller') {
    return res.status(403).json({ message: 'Seller access required' });
  }
  
  res.json({ data: '...' });
});
```

### Frontend - Using Role Utilities

```javascript
import { useAuth } from '@/contexts/AuthContext';
import { isSeller, getEffectiveRole, isSuperAdmin } from '@/utils/roleUtils';

function SellerDashboard() {
  const { user, switchRole } = useAuth();
  
  // Check if user can access this dashboard
  if (!isSeller(user)) {
    return <Navigate to="/unauthorized" />;
  }
  
  const effectiveRole = getEffectiveRole(user);
  const isSwitched = isSuperAdmin(user) && user.activeRole;
  
  return (
    <div>
      <h1>Seller Dashboard</h1>
      {isSwitched && (
        <div className="bg-purple-100 p-3 rounded mb-4">
          <p className="text-sm">
            🔄 You are viewing as: <strong>{effectiveRole}</strong>
            <button onClick={() => switchRole('superadmin')}>
              Return to Admin View
            </button>
          </p>
        </div>
      )}
      {/* Dashboard content */}
    </div>
  );
}
```

### Switching Roles

```javascript
import { useAuth } from '@/contexts/AuthContext';

function SomeComponent() {
  const { switchRole } = useAuth();
  
  const handleSwitch = async (targetRole) => {
    const result = await switchRole(targetRole);
    
    if (result.success) {
      console.log('Switched to:', result.effectiveRole);
      // Optionally redirect to the role's dashboard
      navigate(`/${targetRole}`);
    } else {
      console.error('Switch failed:', result.message);
    }
  };
  
  return (
    <button onClick={() => handleSwitch('seller')}>
      View as Seller
    </button>
  );
}
```

## Database Schema

### User Table Addition

```sql
ALTER TABLE User ADD COLUMN activeRole VARCHAR(255) DEFAULT NULL 
COMMENT 'Current role context for superadmin role-switching - when set, used instead of primary role for dashboard access';
```

## Security Considerations

### 1. Authorization
- Only superadmins can switch roles (enforced by `superAdminOnly` middleware)
- API endpoint validates superadmin status before allowing switch
- Invalid role names are rejected

### 2. Privilege Preservation
- Superadmins ALWAYS bypass role restrictions
- activeRole only affects dashboard context, not permissions
- All middleware checks include superadmin bypass logic

### 3. Audit Trail
- Role switches create notifications in the system
- Each switch is logged with user ID and target role
- Backend logs include activeRole context

### 4. Session Management
- activeRole is persisted in database and localStorage
- Switching roles doesn't require re-authentication
- Logging out clears activeRole context

## Testing Checklist

### Backend Tests
- ✅ Superadmin can switch to any valid role
- ✅ Non-superadmin cannot access switch endpoint
- ✅ Invalid role names are rejected
- ✅ activeRole is saved to database
- ✅ Auth middleware respects activeRole
- ✅ Superadmin bypass works with activeRole set
- ✅ Role-specific suspensions don't affect superadmins

### Frontend Tests
- ✅ RoleSwitcher only visible to superadmins
- ✅ Dropdown shows all available roles
- ✅ Active role is highlighted
- ✅ Switching updates user context immediately
- ✅ Role utilities return correct effective role
- ✅ Dashboard access respects effective role
- ✅ Switching back to superadmin clears activeRole

### Integration Tests
- ✅ Switch to seller → access seller dashboard
- ✅ Switch to marketer → access marketer dashboard
- ✅ Switch to delivery agent → access delivery dashboard
- ✅ Seller profile completeness bypassed for superadmin
- ✅ Suspended roles don't affect superadmin
- ✅ Role-specific data shows correctly based on context

## Troubleshooting

### Issue: RoleSwitcher not appearing
**Solution:** Verify user object has `role: 'superadmin'` or `roles` array includes `'superadmin'`

### Issue: Access denied after switching
**Solution:** Check backend logs for superadmin bypass logic, ensure `isSuperAdmin` check is present

### Issue: activeRole not persisting
**Solution:** Verify database has `activeRole` column and API response includes the field

### Issue: Dashboard shows wrong content
**Solution:** Ensure components use `getEffectiveRole()` or `user.effectiveRole` instead of `user.role`

## Migration Notes

When deploying this feature:

1. **Run database migration** to add `activeRole` column
2. **Deploy backend changes** (models, middleware, controllers, routes)
3. **Deploy frontend changes** (context, components, utilities)
4. **Clear user sessions** (optional, for clean state)
5. **Test with superadmin account** before announcing feature

## API Reference

### Switch Role Endpoint

**Request:**
```http
POST /users/switch-role
Authorization: Bearer <superadmin-token>
Content-Type: application/json

{
  "targetRole": "seller"
}
```

**Success Response (200):**
```json
{
  "message": "Switched to seller role. You retain all superadmin privileges.",
  "user": {
    "id": 1,
    "role": "superadmin",
    "roles": ["superadmin"],
    "activeRole": "seller",
    "effectiveRole": "seller",
    "name": "Admin User",
    "email": "admin@example.com"
  },
  "activeRole": "seller",
  "effectiveRole": "seller"
}
```

**Error Response (403):**
```json
{
  "message": "Only superadmins can switch roles."
}
```

**Error Response (400):**
```json
{
  "message": "Invalid target role: invalid_role"
}
```

### Get Current User

**Request:**
```http
GET /auth/me
Authorization: Bearer <token>
```

**Response includes activeRole:**
```json
{
  "id": 1,
  "role": "superadmin",
  "roles": ["superadmin"],
  "activeRole": "seller",
  "effectiveRole": "seller",
  "name": "Admin User",
  "email": "admin@example.com"
}
```

## Future Enhancements

1. **Role History**: Track all role switches with timestamps
2. **Auto-expiry**: Automatically revert to superadmin after X hours
3. **Role Presets**: Save frequently used role combinations
4. **Impersonation Mode**: Switch to view as a specific user (not just role)
5. **Dashboard Banners**: Show prominent indicator when in switched role
6. **Quick Switch Hotkeys**: Keyboard shortcuts for common role switches

## Related Documentation

- [User Authentication System](./USER_AUTHENTICATION.md)
- [Role-Based Access Control](./RBAC.md)
- [Admin Dashboard Guide](./ADMIN_DASHBOARD.md)
- [Benefit Package System](./BENEFIT_PACKAGE_IMPROVEMENTS.md)
