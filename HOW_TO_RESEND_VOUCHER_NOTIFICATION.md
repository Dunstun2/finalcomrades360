# How to Resend Voucher Notifications - Admin Guide

## 🎯 When to Use This Feature

Use the resend notification feature when:
- Customer reports they never received their voucher code
- Customer accidentally deleted the message
- Gift recipient didn't get the notification
- Customer lost their voucher code and needs it again
- Original notification failed due to network issues

---

## 📋 Step-by-Step Guide

### Step 1: Access Admin Panel
1. Log in to Comrades360 admin dashboard
2. Navigate to **"Voucher Management"** section
3. Click on **"🎟️ Issued Vouchers"** tab

### Step 2: Find the Voucher

You have multiple ways to search:

#### Option A: Search by Code
- If customer knows the voucher code (e.g., COM-VIP-1234)
- Type it in the search box
- Voucher appears immediately

#### Option B: Search by Phone Number
- Type customer's phone number in search box
- System shows all vouchers associated with that number
- Both buyer and recipient numbers are searchable

#### Option C: Search by Name
- Type customer or recipient name
- Shows matching results

#### Option D: Filter by Status
- Use status dropdown to filter:
  - `Active` - Unused vouchers
  - `Partially Redeemed` - Partly used
  - `Fully Redeemed` - Fully used
  - `Expired` - Past expiry date
  - `Revoked` - Canceled vouchers

### Step 3: Locate the Resend Button

In the voucher table, find the **Actions** column (far right).

You'll see several icon buttons:
- 💵 **Adjust Balance** - Modify voucher credit
- 📅 **Extend Expiry** - Extend validity period
- 📤 **Resend Notification** ← **THIS IS THE ONE YOU NEED**
- 🚫 **Revoke** - Cancel the voucher

**The resend button looks like a paper airplane icon (📤)**

### Step 4: Click Resend

1. Click the **📤 Send** icon button
2. System immediately sends notification
3. Success message appears: **"Notification resent for [VOUCHER-CODE]"**

### Step 5: Verify Customer Received It

The notification is sent to:
- **Gift Vouchers:** Recipient's phone number
- **Regular Vouchers:** Buyer's phone number

**Message is sent via:**
1. WhatsApp (primary channel)
2. SMS (automatic fallback if WhatsApp fails)

---

## 📱 What Customer Receives

The customer will receive a formatted message like this:

```
🎁 You received a Gift Voucher!

Hi Dennis,
Comrades360 Administration sent you a Comrades360 voucher worth KES 1,000!

🔑 Voucher Code:
```
COM-VIP-J5BL-HE3M
```

💰 Spending Balance: KES 1,000
📅 Valid Until: 25 Feb 2027
💬 Message: "Complimentary VIP voucher"

🛍️ How to redeem:
Shop on https://comrades360.shop and enter your code at checkout!
Tap the code above to copy it.
```

**Key Features:**
- ✅ Voucher code in **copyable format** (tap once to copy)
- ✅ Current balance clearly shown
- ✅ Expiry date included
- ✅ Direct link to shop
- ✅ Clear redemption instructions

---

## 🎨 Visual Guide

```
┌─────────────────────────────────────────────────────────────┐
│  Voucher Management > Issued Vouchers                       │
├─────────────────────────────────────────────────────────────┤
│  [Search: 0712345678] [Status ▼] [Scope ▼] [🔄 Refresh]   │
├─────────────────────────────────────────────────────────────┤
│ Code         │ Customer       │ Balance  │ Actions         │
├─────────────────────────────────────────────────────────────┤
│ COM-VIP-1234 │ Dennis Mutua   │ KES 1000 │ 💵 📅 📤 🚫   │
│              │ 0712345678     │          │       ↑         │
│              │                │          │   CLICK THIS!   │
└─────────────────────────────────────────────────────────────┘
```

---

## ⚡ Quick Actions

### Scenario 1: "I Never Got My Code"
```
1. Search: 0712345678
2. Find voucher: COM-ABC-1234
3. Click: 📤 (Resend button)
4. Done! Customer gets new message
```

### Scenario 2: "I Deleted the Message"
```
1. Search: Voucher code or phone
2. Click: 📤 Resend
3. Fresh message sent immediately
```

### Scenario 3: Gift Recipient Didn't Receive
```
1. Search: Recipient's phone number
2. Verify it's a gift voucher (check Recipient column)
3. Click: 📤 Resend
4. Gift recipient gets notification
```

---

## 🔍 Troubleshooting

### "Customer Still Didn't Receive It"

**Check these:**
1. ✅ Verify phone number is correct in voucher record
2. ✅ Ask if customer's phone is on
3. ✅ Check if customer blocked the number
4. ✅ Verify customer has WhatsApp installed
5. ✅ SMS should work as backup if WhatsApp fails

**Solution:** 
- Read the voucher code to customer over phone
- Customer can also look it up via public lookup portal

### "Wrong Phone Number on Voucher"

**Solution:**
1. Note the correct phone number
2. Consider issuing a new voucher with correct details
3. Revoke the old one if needed

### "Button Doesn't Appear"

**Check:**
- Are you logged in as admin?
- Do you have admin permissions?
- Try refreshing the page

---

## 📊 Tracking & Logs

Every resend action is logged in the backend:
```
[VOUCHER-NOTIFICATION] Resend triggered for COM-VIP-1234
Target: +254712345678
Channel: WhatsApp (with SMS fallback)
Triggered by: Admin#5
```

This helps with:
- Debugging delivery issues
- Tracking customer support interactions
- Audit trail for notifications sent

---

## 💡 Pro Tips

1. **Search Efficiently**
   - Use phone numbers for fastest search
   - Codes work if customer has it written down
   - Names work but may return multiple results

2. **Verify Before Resending**
   - Check voucher status (active, expired, revoked)
   - Confirm it's the right voucher for the customer
   - Check balance to inform customer

3. **Customer Communication**
   - Tell customer to check WhatsApp first
   - If not there, check SMS inbox
   - Code can be copied with one tap
   - Remind them to save the code somewhere safe

4. **Bulk Requests**
   - If multiple customers need resends, handle one at a time
   - Each resend takes 1-2 seconds
   - System prevents spam/abuse

---

## ⚠️ Important Notes

✅ **Safe to Resend Multiple Times**
- No limit on resends
- Each resend sends a fresh message
- Code remains the same

✅ **Works for All Voucher Types**
- Regular purchased vouchers
- Gift vouchers
- VIP complimentary vouchers
- Admin-issued vouchers

✅ **Automatic Fallback**
- WhatsApp attempted first
- SMS sent automatically if WhatsApp fails
- No manual intervention needed

❌ **Will NOT Work If:**
- Voucher doesn't exist in system
- Phone number is invalid/missing
- Voucher is deleted (not just revoked)

---

## 🎯 Success Indicators

You'll know it worked when:
- ✅ Green success message appears in admin panel
- ✅ Message shows: "Notification resent for [CODE]"
- ✅ Backend logs show successful send
- ✅ Customer confirms receipt (if on call)

---

## 📞 Customer Support Script

**When customer calls:**

> **Customer:** "I didn't get my voucher code"

> **You:** "No problem! I can resend that to you right away. Can I get your phone number?"

> **Customer:** "0712345678"

> **You:** *(Search, find voucher, click resend)* "Done! I've just sent your voucher code to 0712345678. Please check your WhatsApp messages."

> **Customer:** "Got it! Thank you!"

> **You:** "Great! The code is in a format you can tap to copy. Use it at checkout on comrades360.shop. Anything else I can help with?"

---

## 🚀 Summary

**Three clicks to solve the problem:**
1. 🔍 **Search** for voucher
2. 🎯 **Find** in results
3. 📤 **Click** resend button

**Customer gets:**
- ✅ Code in copyable format
- ✅ All voucher details
- ✅ Clear redemption instructions
- ✅ Message on WhatsApp or SMS

**You achieve:**
- ✅ Happy customer
- ✅ Quick resolution
- ✅ Professional service
- ✅ Audit trail maintained

---

## 🎓 Training Checklist

New admin should be able to:
- [ ] Navigate to Voucher Management
- [ ] Switch to Issued Vouchers tab
- [ ] Search by phone, code, or name
- [ ] Identify the resend button (📤 icon)
- [ ] Click resend successfully
- [ ] Verify success message appears
- [ ] Explain to customer what to expect

---

**Need Help?**
Contact system administrator or refer to the technical documentation: `VOUCHER_NOTIFICATION_FEATURE.md`
