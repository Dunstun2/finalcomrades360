# ✅ All Available Actions in Seller Management

## 🎯 Complete Action List

When you click the orange **"Actions"** button on any seller row, you'll see these actions in the UserActionDialog:

---

## 📋 PRIMARY ACTIONS

### 👁️ View Details
**What it does:** Opens the SellerProfileModal with 5 tabs
- Overview (balances, contact, categories, location)
- Business Location (address, GPS, phone)
- Business Names (kitchen/store/service names)
- What They Sell (toggle categories)
- Delivery Fee (set fees)

**When to use:** Need to view or edit complete seller information

---

### ✏️ Edit Profile
**What it does:** Same as "View Details" - opens SellerProfileModal

**When to use:** Quick access to edit seller details

---

### 🕵️ Impersonate
**What it does:**
1. Backs up your admin token
2. Logs you in as the seller
3. You see their dashboard
4. Can logout and restore admin session

**When to use:** 
- Debug seller issues
- Test seller experience
- Help seller navigate their dashboard

**Warning:** You'll be logged out of admin account (token is backed up)

---

## 📞 COMMUNICATION ACTIONS

### ✉️ Send Email
**What it does:** Opens your default email client with seller's email pre-filled

**When to use:** Need to email the seller

---

### 📱 Send SMS
**What it does:** Opens SMS app (mobile) or SMS protocol handler with seller's phone

**When to use:** Send quick text message to seller

---

### 📞 Call
**What it does:** Opens phone dialer with seller's phone number

**When to use:** Need to call the seller directly

---

## 🛡️ ACCOUNT MANAGEMENT

### 🚫 Suspend Seller
**What it does:**
- Prompts for suspension reason
- Blocks seller from accessing dashboard
- Logs suspension reason
- Changes status to "Suspended"

**When appears:** Only when seller is currently **Active**

**When to use:**
- Fraudulent activity detected
- Policy violations
- Customer complaints
- Investigation needed

**How it works:**
1. Click "Suspend Seller"
2. Alert prompt: "Enter admin password to suspend this seller:"
3. Type your admin password
4. Seller suspended immediately
5. Status badge changes to "Suspended" (red)

---

### ✅ Reactivate Seller
**What it does:**
- Restores seller dashboard access
- Removes suspension
- Changes status back to "Active"

**When appears:** Only when seller is currently **Suspended**

**When to use:**
- Issue resolved
- Suspension was temporary
- Seller appealed successfully
- Investigation complete (seller cleared)

**How it works:**
1. Click "Reactivate Seller"
2. Confirm action
3. Seller unsuspended immediately
4. Status badge changes to "Active" (green)

---

## 🔄 Suspend/Reactivate Toggle

**Important:** You will ONLY see ONE of these at a time:

```
If seller status is ACTIVE:
  → You see: "🚫 Suspend Seller" button

If seller status is SUSPENDED:
  → You see: "✅ Reactivate Seller" button
```

**Example Flow:**
```
1. Seller is Active
   → Click Actions → See "Suspend Seller" button
   
2. Click "Suspend Seller" → Enter reason → Confirm
   → Seller now Suspended
   
3. Click Actions again on same seller
   → Now see "Reactivate Seller" button (Suspend is gone)
   
4. Click "Reactivate Seller" → Confirm
   → Seller Active again
   → Button changes back to "Suspend Seller"
```

---

## 📊 Visual Layout in Dialog

```
╔═══════════════════════════════════════════════════════════╗
║  👤 John Me                                          [✕]  ║
║  me633852@gmail.com                                       ║
║  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   ║
║  [Active] [✓ Email Verified] [✓ Phone Verified]          ║
╠═══════════════════════════════════════════════════════════╣
║                                                           ║
║  PRIMARY ACTIONS                                          ║
║  ┌────────────────────┬────────────────────┐             ║
║  │ 👁️ View Details    │ ✏️ Edit Profile    │             ║
║  │ See full profile   │ Modify user data   │             ║
║  └────────────────────┴────────────────────┘             ║
║  ┌────────────────────┬────────────────────┐             ║
║  │ 🕵️ Impersonate     │                    │             ║
║  │ Log in as user     │                    │             ║
║  └────────────────────┴────────────────────┘             ║
║                                                           ║
║  COMMUNICATION                                            ║
║  ┌─────────┬─────────┬─────────┐                         ║
║  │ ✉️ Email│ 📱 SMS  │ 📞 Call │                         ║
║  └─────────┴─────────┴─────────┘                         ║
║                                                           ║
║  ACCOUNT MANAGEMENT                                       ║
║  ┌────────────────────┬────────────────────┐             ║
║  │ 🚫 Suspend Seller  │                    │  ← If Active║
║  │ Suspend dashboard  │                    │             ║
║  └────────────────────┴────────────────────┘             ║
║           OR (if suspended)                               ║
║  ┌────────────────────┬────────────────────┐             ║
║  │ ✅ Reactivate      │                    │  ← If Susp. ║
║  │ Restore access     │                    │             ║
║  └────────────────────┴────────────────────┘             ║
║                                                           ║
║  QUICK INFO                                               ║
║  ┌─────────────────────────────────────────┐             ║
║  │ Email: me633852@gmail.com               │             ║
║  │ Phone: +254757588395                    │             ║
║  │ Role: seller                            │             ║
║  │ Sales Balance: KES 5,945                │             ║
║  └─────────────────────────────────────────┘             ║
║                                                           ║
║                                      [Close]              ║
╚═══════════════════════════════════════════════════════════╝
```

---

## 🎓 Usage Examples

### Example 1: Handle Fraudulent Seller
```
1. Navigate to "All Sellers" tab
2. Find suspicious seller
3. Click orange "Actions" button
4. Click "👁️ View Details" to investigate
5. Review their orders, products, activity
6. If fraudulent:
   - Close profile modal
   - Click "Actions" again
   - Click "🚫 Suspend Seller"
   - Enter password
   - Type reason: "Fraudulent listings - customer complaint #1234"
   - Confirm
7. Seller suspended → Red "Suspended" badge appears
```

---

### Example 2: Reactivate After Investigation
```
1. Navigate to "All Sellers" tab
2. Filter or search for suspended seller (red badge)
3. Click orange "Actions" button
4. Notice: "✅ Reactivate Seller" button is now visible
5. Click "Reactivate Seller"
6. Confirm action
7. Seller reactivated → Green "Active" badge appears
```

---

### Example 3: Quick Communication
```
1. Find seller in table
2. Click "Actions" button
3. Choose communication method:
   - "✉️ Email" → Opens mailto:seller@email.com
   - "📱 SMS" → Opens SMS app with seller's number
   - "📞 Call" → Opens phone dialer with seller's number
4. Send message or make call
```

---

### Example 4: Help Seller with Dashboard Issue
```
1. Seller reports: "I can't find my orders"
2. Find seller in table
3. Click "Actions" button
4. Click "🕵️ Impersonate"
5. Confirm warning
6. You're now logged in as seller
7. Navigate their dashboard
8. See what they see
9. Identify issue
10. Take screenshots
11. Logout (or close browser)
12. Your admin session automatically restores
13. Contact seller with solution
```

---

## ⚠️ Important Notes

### About Reactivate Button
**Q: Why don't I see the "Reactivate Seller" button?**

**A:** You'll ONLY see it when viewing a **suspended** seller. 

**How to test:**
1. Find an active seller
2. Click Actions → Suspend Seller → Suspend them
3. Status badge turns red "Suspended"
4. Click Actions again on same seller
5. Now you'll see "✅ Reactivate Seller" button

### About Suspension
- Requires admin password for security
- Reason is logged in database
- Seller cannot access dashboard while suspended
- Their products/services remain visible to customers
- Can be reactivated at any time

### About Impersonation
- Your admin token is safely backed up
- You see exactly what seller sees
- Useful for debugging and training
- Logout restores your admin session
- Security audit log may track impersonations

---

## 🔒 Security Features

### Password Confirmation
- Suspension requires admin password
- Prevents accidental suspensions
- Adds security audit trail

### Token Backup
- Impersonation backs up admin token
- Automatically restored on logout
- No risk of losing admin access

### Action Logging
- All actions are logged (backend)
- Suspension reasons stored
- Audit trail for compliance

---

## ✅ Summary

**Total Actions Available:** 9

**Primary Actions (3):**
- View Details
- Edit Profile
- Impersonate

**Communication (3):**
- Send Email
- Send SMS
- Call

**Account Management (2 - toggle):**
- Suspend Seller (when active)
- Reactivate Seller (when suspended)

**Additional Actions (1):**
- Quick Info display (always visible)

---

## 🛠️ For Developers

### To Add New Action

Edit `SellerManagement.jsx`:

```jsx
// 1. Create handler function
const handleYourAction = async (seller) => {
    // Your logic here
};

// 2. Add to UserActionDialog actions prop
<UserActionDialog
    actions={{
        // ... existing actions
        onYourAction: actionDialogSeller ? () => {
            setShowActionDialog(false);
            handleYourAction(actionDialogSeller);
        } : null,
    }}
/>
```

Then update `UserActionDialog.jsx` to display the new action button.

---

**Status:** ✅ All actions implemented and functional
**Location:** Admin Dashboard → Sellers → All Sellers → Actions button
**Last Updated:** January 2025
