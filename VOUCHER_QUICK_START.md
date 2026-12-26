# 🚀 Voucher Award System - Quick Start Guide

## ⚡ TL;DR - Award a Voucher in 30 Seconds

### Basic Award
```bash
POST /api/vouchers/admin/issue
{
  "recipientName": "John Doe",
  "recipientPhone": "0712345678",    # ✅ REQUIRED
  "initialValue": 500                 # Amount in KES
}
```

### Scheduled Award (e.g., Black Friday)
```bash
POST /api/vouchers/admin/issue
{
  "recipientName": "Jane Smith",
  "recipientPhone": "0722334455",
  "initialValue": 1000,
  "validFrom": "2024-11-29T00:00:00Z",  # 🆕 Becomes usable on this date
  "fixedExpiryDate": "2024-12-05T23:59:59Z"
}
```

---

## 📊 Visual Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    ADMIN AWARDS VOUCHER                         │
│                                                                 │
│  POST /api/vouchers/admin/issue                                │
│  {                                                              │
│    recipientPhone: "0712345678"  ✅ MANDATORY                  │
│    recipientEmail: "john@xyz.com" (optional)                   │
│    initialValue: 500                                           │
│    validFrom: "2024-12-25" (optional - for scheduling)        │
│  }                                                              │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ↓
         ┌────────────────────────┐
         │  Is validFrom future?  │
         └────────┬───────┬───────┘
                  │       │
           YES ◄──┘       └──► NO
            │                  │
            ↓                  ↓
    ┌──────────────┐    ┌──────────────┐
    │   PENDING    │    │    ACTIVE    │
    │ Not usable   │    │ Ready to use │
    │   yet        │    │  immediately │
    └──────┬───────┘    └──────┬───────┘
           │                   │
           │ (wait until       │
           │  validFrom)       │
           │                   │
           ↓                   │
    ┌──────────────┐          │
    │   ACTIVE     │◄─────────┘
    │ Now usable   │
    └──────┬───────┘
           │
           ↓
    ┌─────────────────────┐
    │  CUSTOMER RECEIVES  │
    │  SMS/WhatsApp       │
    │  with CODE          │
    └──────┬──────────────┘
           │
           ↓
    ┌─────────────────────┐
    │ Customer shops &    │
    │ enters code at      │
    │ checkout            │
    └──────┬──────────────┘
           │
           ↓
    ┌─────────────────────┐
    │ System sends OTP    │
    │ to phone for        │
    │ verification        │
    └──────┬──────────────┘
           │
           ↓
    ┌─────────────────────┐
    │ Customer enters OTP │
    └──────┬──────────────┘
           │
           ↓
    ┌─────────────────────┐
    │ Voucher REDEEMED!   │
    │ Balance deducted    │
    └─────────────────────┘
```

---

## 🎯 Real-World Examples

### Example 1: Welcome Bonus
**Scenario:** New customer signs up

```json
{
  "recipientName": "Alice Kamau",
  "recipientPhone": "0712345678",
  "recipientEmail": "alice@email.com",
  "initialValue": 500,
  "notes": "Welcome to Comrades360!"
}
```

**Result:**
- ✅ Alice gets KES 500 voucher
- ✅ SMS sent immediately
- ✅ Can use right away

---

### Example 2: Birthday Gift
**Scenario:** Award on customer's birthday

```json
{
  "recipientName": "Bob Mwangi",
  "recipientPhone": "0722334455",
  "initialValue": 500,
  "validFrom": "2024-12-25T00:00:00Z",
  "validityDays": 7,
  "notes": "🎉 Happy Birthday Bob! Enjoy KES 500 on us."
}
```

**Result:**
- ✅ Voucher issued today
- ⏰ Becomes usable Dec 25
- ⏱️ Valid for 7 days
- ✅ SMS sent on Dec 25

---

### Example 3: Black Friday Campaign
**Scenario:** Award vouchers for Black Friday sale

```json
{
  "recipientName": "Carol Njeri",
  "recipientPhone": "0733445566",
  "recipientEmail": "carol@email.com",
  "initialValue": 1000,
  "validFrom": "2024-11-29T00:00:00Z",
  "fixedExpiryDate": "2024-12-05T23:59:59Z",
  "applicableScope": "all",
  "notes": "Black Friday Special - Valid Nov 29 - Dec 5"
}
```

**Result:**
- ✅ KES 1000 voucher
- ⏰ Usable from Nov 29
- ⏳ Expires Dec 5
- 📱 Customer notified

---

### Example 4: FastFood Only Voucher
**Scenario:** Promote fast food orders

```json
{
  "recipientName": "David Ochieng",
  "recipientPhone": "0744556677",
  "initialValue": 300,
  "applicableScope": "fastfood",
  "minOrderValue": 200,
  "validityDays": 30,
  "notes": "FastFood Promo - Min order KES 200"
}
```

**Result:**
- ✅ KES 300 for fast food only
- ✅ Min order KES 200
- ✅ Valid 30 days

---

## 🔥 Pro Tips

### 1. Bulk Awards (Coming Soon)
Currently: Award one at a time
Future: Import CSV with multiple recipients

### 2. Auto-Expiry Notifications
System automatically:
- Checks expiry dates daily
- Marks vouchers as expired
- Sends reminder 3 days before expiry

### 3. Customer Can Check Balance
```bash
POST /api/vouchers/lookup
{
  "code": "COM-VIP-XXXX-YYYY",
  "phone": "0712345678"
}
```

### 4. Admin Can Adjust Anytime
```bash
POST /api/vouchers/admin/:id/adjust
{
  "newBalance": 300,
  "reason": "Customer complaint resolved"
}
```

---

## ⚙️ Configuration Options

### Amount (initialValue)
- Min: Any positive number
- Max: No limit
- Recommended: 100 - 5000 KES

### Validity Period
**Option A: Days**
```json
{ "validityDays": 90 }  // 90 days from today
```

**Option B: Fixed Date**
```json
{ "fixedExpiryDate": "2024-12-31T23:59:59Z" }
```

### Scope (applicableScope)
- `"all"` - Any product/service (default)
- `"fastfood"` - Fast food only
- `"products"` - Physical products only
- `"services"` - Services only

### Min Order Value
```json
{ "minOrderValue": 200 }  // Customer must spend at least KES 200
```

---

## 📱 Customer Notification Example

When you award a voucher, customer receives:

```
🎁 You received a Gift Voucher!

Hi John Kamau,
Comrades360 Administration sent you a voucher worth KES 500!

🔑 Voucher Code: COM-VIP-X7K9-M3P2
💰 Spending Balance: KES 500
📅 Valid Until: Feb 22, 2025

🛍️ How to redeem:
Shop on https://comrades360.shop and enter 
your code COM-VIP-X7K9-M3P2 at checkout!
```

---

## 🧪 Testing Checklist

### ✅ Test 1: Basic Award
```bash
curl -X POST http://localhost:5000/api/vouchers/admin/issue \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"recipientName":"Test User","recipientPhone":"0712345678","initialValue":500}'
```
**Expected:** Status 201, voucher created, SMS sent

### ✅ Test 2: Without Phone (Should Fail)
```bash
curl -X POST http://localhost:5000/api/vouchers/admin/issue \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"recipientName":"Test User","initialValue":500}'
```
**Expected:** Status 400, error "phone number required"

### ✅ Test 3: Scheduled Voucher
```bash
curl -X POST http://localhost:5000/api/vouchers/admin/issue \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"recipientName":"Future User","recipientPhone":"0722334455","initialValue":1000,"validFrom":"2024-12-31T00:00:00Z"}'
```
**Expected:** Status 201, status = "pending"

### ✅ Test 4: Customer Lookup
```bash
curl -X POST http://localhost:5000/api/vouchers/lookup \
  -H "Content-Type: application/json" \
  -d '{"code":"COM-VIP-XXXX-YYYY","phone":"0712345678"}'
```
**Expected:** Status 200, voucher details returned

---

## 🎓 Common Questions

### Q: Can I award without email?
**A:** Yes! Phone is mandatory, email is optional.

### Q: What happens if validFrom is in future?
**A:** Voucher status = "pending". Becomes "active" on validFrom date.

### Q: Can customer use voucher before validFrom?
**A:** No. System rejects with friendly error message.

### Q: Can I change validFrom after issuing?
**A:** Yes, use extend endpoint or admin panel.

### Q: Does customer need an account?
**A:** No! Guest vouchers work. If they create account with same phone, auto-links.

### Q: Can same person get multiple vouchers?
**A:** Yes! No limits.

---

## 🚨 Troubleshooting

### Error: "Phone number is mandatory"
**Solution:** Include `recipientPhone` in request

### Error: "Invalid phone format"
**Solution:** Use format `07XX`, `01XX`, or `+254XX`

### Error: "validFrom must be before expiresAt"
**Solution:** Check date order

### Voucher shows "pending"
**Reason:** validFrom is in future
**Solution:** Wait until validFrom date

### Customer can't redeem
**Check:**
1. Is status "active"?
2. Has it expired?
3. Is validFrom date reached?
4. Does phone match?

---

## 📞 Support

**Need Help?**
- 📄 Full Guide: `/VOUCHER_AWARD_SYSTEM.md`
- 📋 Summary: `/VOUCHER_IMPLEMENTATION_SUMMARY.md`
- 💻 Code: `/backend/modules/vouchers/`

---

## 🎉 You're Ready!

Start awarding vouchers now:

1. Get your admin token
2. Use the API endpoint
3. Specify phone + amount
4. Customer receives notification
5. Done! ✅

**Happy awarding! 🎁**
