# Superadmin Role Switching - Test Plan

## Test Environment Setup

### Prerequisites
1. Database with User table including `activeRole` column
2. At least one superadmin user account
3. Test accounts for seller, marketer, and delivery agent (optional)
4. Backend server running
5. Frontend application running

### Test Data
- **Superadmin User**: email: `admin@test.com`, password: `admin123`
- **Regular Seller**: email: `seller@test.com`, password: `seller123`

---

## Backend Tests

### Test 1: Database Migration
**Objective**: Verify activeRole column exists

**Steps:**
1. Run migration: `npm run migrate` or `npx sequelize-cli db:migrate`
2. Check database schema

**Expected Result:**
- User table has `activeRole` column (VARCHAR, nullable)
- Column default value is NULL
- Index exists on activeRole

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 2: Switch Role API - Success
**Objective**: Superadmin can switch to valid role

**Steps:**
1. Login as superadmin
2. POST `/users/switch-role` with body: `{ "targetRole": "seller" }`
3. Check response

**Expected Result:**
```json
{
  "message": "Switched to seller role. You retain all superadmin privileges.",
  "user": { "activeRole": "seller", "effectiveRole": "seller" },
  "activeRole": "seller",
  "effectiveRole": "seller"
}
```
- Status code: 200
- Database User record has `activeRole = 'seller'`

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 3: Switch Role API - Invalid Role
**Objective**: Invalid role names are rejected

**Steps:**
1. Login as superadmin
2. POST `/users/switch-role` with body: `{ "targetRole": "invalid_role" }`

**Expected Result:**
- Status code: 400
- Error message: "Invalid target role: invalid_role"
- Database User record unchanged

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 4: Switch Role API - Non-Superadmin
**Objective**: Regular users cannot switch roles

**Steps:**
1. Login as regular user (seller/customer)
2. POST `/users/switch-role` with body: `{ "targetRole": "marketer" }`

**Expected Result:**
- Status code: 403
- Error message: "Super admin access required" or "Only superadmins can switch roles"

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 5: Switch Back to Superadmin
**Objective**: Switching to superadmin clears activeRole

**Steps:**
1. Login as superadmin with activeRole set to "seller"
2. POST `/users/switch-role` with body: `{ "targetRole": "superadmin" }`

**Expected Result:**
- Status code: 200
- Message: "Switched back to superadmin role"
- `activeRole` is NULL in database
- `effectiveRole` equals primary role

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 6: Auth Middleware - Effective Role
**Objective**: Middleware uses activeRole when set

**Steps:**
1. Switch superadmin to "seller" role
2. Make request to seller-only endpoint
3. Check request logs

**Expected Result:**
- Log shows: `Superadmin access granted. ActiveRole: seller`
- Request succeeds (superadmin bypass)
- Effective role in context is "seller"

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 7: Seller Profile Check - Superadmin Bypass
**Objective**: Superadmin bypasses seller profile completeness

**Steps:**
1. Superadmin with incomplete business profile
2. Switch to "seller" role
3. Access endpoint with `checkSellerProfile` middleware

**Expected Result:**
- Request succeeds
- No "profile incomplete" error
- Superadmin bypass works

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 8: Role Suspension - Superadmin Bypass
**Objective**: Suspended roles don't affect superadmin

**Steps:**
1. Set `suspendedRoles = ["seller"]` for superadmin user
2. Switch to "seller" role
3. Access seller dashboard

**Expected Result:**
- Access granted (superadmin bypass)
- No suspension error

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 9: GET /auth/me - Returns activeRole
**Objective**: User profile includes activeRole

**Steps:**
1. Switch superadmin to "marketer"
2. GET `/auth/me`

**Expected Result:**
```json
{
  "id": 1,
  "role": "superadmin",
  "roles": ["superadmin"],
  "activeRole": "marketer",
  "effectiveRole": "marketer"
}
```

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 10: Persistence Across Sessions
**Objective**: activeRole persists after logout/login

**Steps:**
1. Switch superadmin to "seller"
2. Logout
3. Login again
4. Check user data

**Expected Result:**
- activeRole is still "seller" in database
- User object includes activeRole on login
- Role context is preserved

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

## Frontend Tests

### Test 11: RoleSwitcher Visibility
**Objective**: RoleSwitcher only appears for superadmins

**Steps:**
1. Login as superadmin
2. Check navbar
3. Logout and login as regular user
4. Check navbar

**Expected Result:**
- Superadmin sees RoleSwitcher dropdown
- Regular user doesn't see RoleSwitcher

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 12: RoleSwitcher UI - Available Roles
**Objective**: All roles are listed in dropdown

**Steps:**
1. Login as superadmin
2. Click RoleSwitcher dropdown

**Expected Result:**
- Dropdown shows: Superadmin, Customer, Seller, Marketer, Delivery Agent
- Each role has appropriate icon
- Current role is highlighted

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 13: Switch Role from UI
**Objective**: Clicking role in dropdown switches context

**Steps:**
1. Login as superadmin
2. Click RoleSwitcher
3. Click "Seller"
4. Wait for response

**Expected Result:**
- Loading indicator appears
- Success message shows: "Switched to seller role..."
- Dropdown closes automatically
- User context updates (check console)
- `user.activeRole = "seller"`

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 14: Error Handling in UI
**Objective**: UI shows error if switch fails

**Steps:**
1. Disconnect from server or cause API error
2. Try to switch roles

**Expected Result:**
- Error message appears in dropdown
- UI doesn't freeze
- Previous role context maintained

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 15: Role Utils - getEffectiveRole()
**Objective**: Utility returns activeRole when set

**Steps:**
1. Switch to "marketer"
2. In browser console:
```javascript
import { getEffectiveRole } from '/src/utils/roleUtils';
const user = JSON.parse(localStorage.getItem('user'));
console.log(getEffectiveRole(user));
```

**Expected Result:**
- Returns "marketer"

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 16: Role Utils - isSuperAdmin()
**Objective**: Function always returns true for superadmin

**Steps:**
1. Switch to any role
2. Check `isSuperAdmin(user)` in console

**Expected Result:**
- Always returns `true` regardless of activeRole

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 17: Role Utils - hasRole()
**Objective**: Function respects activeRole

**Steps:**
1. Switch to "seller"
2. Check:
```javascript
hasRole(user, 'seller')   // should be true
hasRole(user, 'marketer') // should be true (superadmin bypass)
```

**Expected Result:**
- Superadmin has access to all roles

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

## Integration Tests

### Test 18: Navigate to Seller Dashboard
**Objective**: Switching to seller allows seller dashboard access

**Steps:**
1. Login as superadmin
2. Switch to "seller" role
3. Navigate to `/seller`

**Expected Result:**
- Dashboard loads successfully
- Shows seller-specific content
- No access denied errors

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 19: Navigate to Marketer Dashboard
**Objective**: Switching to marketer allows marketer dashboard access

**Steps:**
1. Login as superadmin
2. Switch to "marketer" role
3. Navigate to `/marketing`

**Expected Result:**
- Dashboard loads successfully
- Shows marketer-specific content
- Marketing tools are accessible

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 20: Navigate to Delivery Dashboard
**Objective**: Switching to delivery agent allows delivery dashboard access

**Steps:**
1. Login as superadmin
2. Switch to "delivery_agent" role
3. Navigate to `/delivery`

**Expected Result:**
- Dashboard loads successfully
- Shows delivery-specific content
- Delivery tasks visible

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 21: Context-Specific Data Display
**Objective**: Dashboard shows data appropriate for active role

**Steps:**
1. Switch to "seller"
2. Navigate to seller dashboard
3. Check products list

**Expected Result:**
- Shows all products (superadmin view)
- But displays seller-specific UI/filters
- Can create products as seller

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 22: Multi-Tab Consistency
**Objective**: Role switch syncs across tabs

**Steps:**
1. Open app in two browser tabs
2. In tab 1, switch to "seller"
3. Check tab 2

**Expected Result:**
- Tab 2 reflects role change (if using localStorage events)
- Or refreshing tab 2 shows correct role

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 23: Page Refresh Preserves Context
**Objective**: activeRole persists after page reload

**Steps:**
1. Switch to "marketer"
2. Refresh page (F5)
3. Check user context

**Expected Result:**
- User still viewing as "marketer"
- RoleSwitcher shows correct active role
- Dashboard context maintained

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 24: Switch Role and Create Product
**Objective**: Can perform role-specific actions

**Steps:**
1. Switch to "seller"
2. Navigate to seller dashboard
3. Create a new product
4. Check product's sellerId

**Expected Result:**
- Product created successfully
- SellerId = superadmin's user ID
- No permission errors

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 25: Switch Role and View Orders
**Objective**: Order filtering respects role context

**Steps:**
1. Switch to "seller"
2. View orders in seller dashboard
3. Switch to "delivery_agent"
4. View orders in delivery dashboard

**Expected Result:**
- Each dashboard shows appropriate orders
- Seller view: orders for products they sell
- Delivery view: assigned delivery tasks

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

## Security Tests

### Test 26: API Authorization Still Required
**Objective**: activeRole doesn't bypass auth requirement

**Steps:**
1. Logout
2. Try to access `/users/switch-role` without token

**Expected Result:**
- Status code: 401
- Error: "Authentication required" or "No token"

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 27: Cannot Switch to Non-Existent Role
**Objective**: System validates role names

**Steps:**
1. POST `/users/switch-role` with `{ "targetRole": "hacker" }`

**Expected Result:**
- Status code: 400
- Error: "Invalid target role"

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 28: Regular User Cannot Forge activeRole
**Objective**: Non-superadmin can't set activeRole manually

**Steps:**
1. Login as regular user
2. Try to modify localStorage:
```javascript
let user = JSON.parse(localStorage.getItem('user'));
user.activeRole = 'admin';
localStorage.setItem('user', JSON.stringify(user));
```
3. Make API request

**Expected Result:**
- Server ignores forged activeRole
- User still has limited permissions
- No elevated access granted

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 29: Audit Trail Created
**Objective**: Role switches are logged

**Steps:**
1. Switch to "seller"
2. Check notifications table in database

**Expected Result:**
- Notification created for user
- Title: "Role Switch"
- Message: "You are now viewing the platform as: seller"

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 30: No Privilege Escalation
**Objective**: Regular users can't escalate via activeRole

**Steps:**
1. Create regular customer account
2. Manually set their `activeRole` in database to "superadmin"
3. Login and try admin operations

**Expected Result:**
- Admin operations fail
- Access denied errors
- activeRole has no effect for non-superadmins

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

## Performance Tests

### Test 31: Database Query Performance
**Objective**: activeRole doesn't slow queries

**Steps:**
1. Run query with activeRole index
2. Check execution time

**Expected Result:**
- Query completes in <50ms
- Index is used (check EXPLAIN query)

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 32: Frontend Switch Speed
**Objective**: Role switch is instant

**Steps:**
1. Time role switch operation
2. Measure from click to UI update

**Expected Result:**
- Response in <500ms
- UI updates immediately
- No lag or freeze

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

## Edge Cases

### Test 33: Switch to Same Role
**Objective**: Switching to current role is safe

**Steps:**
1. Already viewing as "seller"
2. Click "Seller" again in dropdown

**Expected Result:**
- No API call made (optimized)
- OR call succeeds with no changes
- No errors

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 34: Rapid Role Switches
**Objective**: System handles quick successive switches

**Steps:**
1. Click seller
2. Immediately click marketer
3. Immediately click delivery_agent

**Expected Result:**
- All requests complete
- Final activeRole is correct (last clicked)
- No race conditions

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

### Test 35: Empty/Null Target Role
**Objective**: Invalid payloads are rejected

**Steps:**
1. POST `/users/switch-role` with empty body `{}`
2. POST with `{ "targetRole": null }`
3. POST with `{ "targetRole": "" }`

**Expected Result:**
- Status code: 400
- Error: "Target role is required" or similar

**Status:** ⬜ Not Tested | ✅ Passed | ❌ Failed

---

## Test Summary

**Total Tests:** 35

**Passed:** _____  
**Failed:** _____  
**Not Tested:** _____  

**Critical Issues:** _____  
**Minor Issues:** _____  

**Overall Status:** ⬜ Pending | ✅ All Passed | ⚠️ Some Failed | ❌ Major Failures

---

## Test Notes

**Tester Name:**  
**Date:**  
**Environment:** Development | Staging | Production  
**Browser:** Chrome | Firefox | Safari | Edge  
**Notes:**

---

## Issues Found

| Test # | Issue Description | Severity | Status |
|--------|-------------------|----------|--------|
|        |                   |          |        |

---

## Sign-off

**Tested By:** ________________  
**Date:** ________________  
**Approved By:** ________________  
**Date:** ________________
