# Superadmin Role Switching - Quick Start Guide

## ✅ Setup Complete!

The database migration has been successfully applied. The `activeRole` column is now in the User table.

**Verification Results:**
- ✅ `activeRole` column exists (VARCHAR(255), nullable)
- ✅ Index created on `activeRole` column
- ✅ Helper methods working (`isSuperAdmin()`, `getEffectiveRole()`)
- ✅ Superadmin user found (ID: 1, Name: John Me)

---

## 🚀 How to Use Role Switching

### Step 1: Start the Application

**Development Mode:**
```bash
npm run dev
```

**Without WhatsApp (faster startup):**
```bash
npm run dev:no-wa
```

### Step 2: Login as Superadmin

1. Open your browser to the frontend URL (usually `http://localhost:5173`)
2. Login with your superadmin credentials:
   - Email: `admin@example.com` (or your superadmin email)
   - Password: Your password

### Step 3: Find the Role Switcher

Once logged in, look at the **top navbar** (to the right of notifications):
- You'll see a purple/indigo gradient button
- It shows your current role with an icon
- Click it to open the role switcher dropdown

### Step 4: Switch Roles

**Available Roles:**
- 🛡️ **Superadmin** - Default admin view
- 👤 **Customer** - Regular customer experience
- 🛍️ **Seller** - Seller dashboard access
- 📢 **Marketer** - Marketing dashboard access
- 🚚 **Delivery Agent** - Delivery dashboard access

**To Switch:**
1. Click the RoleSwitcher button in navbar
2. Select the role you want to view as
3. Wait for success message
4. Navigate to that role's dashboard

### Step 5: Test Different Dashboards

**As Seller:**
```
http://localhost:5173/seller
```
- View seller dashboard
- Create products
- Manage orders
- Full access with seller context

**As Marketer:**
```
http://localhost:5173/marketing
```
- Access marketing tools
- View referral analytics
- Create campaigns

**As Delivery Agent:**
```
http://localhost:5173/delivery
```
- View assigned deliveries
- Update delivery status
- Manage delivery tasks

### Step 6: Return to Admin View

1. Click RoleSwitcher button
2. Select **Superadmin**
3. You're back to full admin dashboard

---

## 🎯 What You Can Do

### While in Switched Role:

✅ **Access role-specific dashboards**
- See exactly what users in that role see
- Test role-specific features

✅ **Maintain superadmin privileges**
- Bypass all restrictions
- Full data access
- No profile completeness checks
- No suspension restrictions

✅ **Perform role actions**
- Create products as seller
- Create campaigns as marketer
- Manage deliveries as delivery agent

✅ **Debug role-specific issues**
- Experience bugs from user perspective
- Test role-based features
- Verify permissions

---

## 🔍 Verification Commands

**Check migration status:**
```bash
npm run db:migrate:status
```

**Verify activeRole column:**
```bash
node backend/scripts/verify_active_role.js
```

**View current database schema:**
```bash
cd backend
npx sequelize-cli db:migrate:status
```

---

## 🛠️ Developer Tools

### Check User's Active Role (Browser Console)

```javascript
// Get current user
const user = JSON.parse(localStorage.getItem('user'));
console.log('Role:', user.role);
console.log('Active Role:', user.activeRole);
console.log('Effective Role:', user.effectiveRole);
```

### Use Role Utilities (React Component)

```javascript
import { useAuth } from '@/contexts/AuthContext';
import { getEffectiveRole, isSuperAdmin, isSeller } from '@/utils/roleUtils';

function MyComponent() {
  const { user, switchRole } = useAuth();
  
  console.log('Effective Role:', getEffectiveRole(user));
  console.log('Is SuperAdmin:', isSuperAdmin(user));
  console.log('Is Seller:', isSeller(user));
  
  // Switch to seller
  const handleSwitch = async () => {
    const result = await switchRole('seller');
    if (result.success) {
      console.log('Switched to:', result.effectiveRole);
    }
  };
  
  return <button onClick={handleSwitch}>Switch to Seller</button>;
}
```

### Backend API Testing (Postman/Insomnia)

**Switch Role:**
```http
POST http://localhost:6001/users/switch-role
Authorization: Bearer <your-superadmin-token>
Content-Type: application/json

{
  "targetRole": "seller"
}
```

**Check Current User:**
```http
GET http://localhost:6001/auth/me
Authorization: Bearer <your-token>
```

Response should include:
```json
{
  "role": "superadmin",
  "roles": ["superadmin"],
  "activeRole": "seller",
  "effectiveRole": "seller"
}
```

---

## 📊 Visual Indicators

### In the UI:

1. **RoleSwitcher Button** (Navbar)
   - Shows current role name
   - Purple/indigo gradient
   - Icon changes per role

2. **Active Role Indicator** (Dropdown)
   - Current role highlighted in purple
   - Checkmark next to active role
   - Other roles shown in default colors

3. **Success Message** (After Switch)
   - Green background with checkmark
   - Shows switched role name
   - Auto-closes after 1.5 seconds

---

## ⚠️ Important Notes

### Security

🔒 **Only superadmins can switch roles**
- Regular users cannot access the switch API
- RoleSwitcher component only visible to superadmins
- Backend validates superadmin status

🔒 **Privileges are preserved**
- You always have full superadmin access
- Switching to "seller" doesn't reduce permissions
- All restrictions are bypassed

🔒 **Audit trail exists**
- Every switch creates a notification
- Backend logs include activeRole context

### Behavior

📌 **Role persists across sessions**
- If you switch to "seller" and logout
- When you login again, you're still viewing as "seller"
- Intentional design for testing workflows

📌 **Role context affects display**
- Dashboard shows data appropriate for role
- But you have access to ALL data
- UI adapts to role context

📌 **Switching back clears activeRole**
- Selecting "Superadmin" from dropdown
- Sets activeRole to NULL in database
- Returns to default admin view

---

## 🐛 Troubleshooting

### RoleSwitcher Not Appearing?

**Check user role:**
```javascript
console.log(JSON.parse(localStorage.getItem('user')));
```

**Should see:**
```json
{
  "role": "superadmin",
  "roles": ["superadmin"]
}
```

**If not superadmin:**
- Login with correct superadmin account
- Or update user role in database

### Can't Switch Roles?

**Check browser console for errors:**
- Open DevTools (F12)
- Check Console tab
- Look for API errors

**Common issues:**
- Backend not running
- Not authenticated
- Token expired

**Solution:**
- Start backend: `npm run dev`
- Re-login to get fresh token
- Check backend logs

### Database Error?

**If migration didn't run:**
```bash
npm run db:migrate
```

**If column doesn't exist:**
```bash
node backend/scripts/verify_active_role.js
```

---

## 📚 Full Documentation

For complete details, see:

- **Feature Guide**: `SUPERADMIN_ROLE_SWITCHING.md`
- **Test Plan**: `ROLE_SWITCHING_TEST_PLAN.md`
- **Implementation**: `IMPLEMENTATION_SUMMARY.md`

---

## ✨ Quick Reference

| Action | Command/Location |
|--------|------------------|
| Start app | `npm run dev` |
| Migrate DB | `npm run db:migrate` |
| Verify setup | `node backend/scripts/verify_active_role.js` |
| Find switcher | Navbar → Right side → After notifications |
| Switch role | Click switcher → Select role |
| Return to admin | Click switcher → Select "Superadmin" |
| Check console | F12 → Console → Type commands |

---

## 🎉 You're Ready!

The role-switching system is fully functional. Start the app and try switching between different roles to experience the platform from various user perspectives!

**Happy Testing! 🚀**
