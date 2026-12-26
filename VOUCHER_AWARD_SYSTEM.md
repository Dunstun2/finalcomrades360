# 🎁 Voucher Award System - Admin Guide

## Overview
The enhanced voucher award system allows administrators to issue personalized vouchers to specific customers by phone number (mandatory) and optional email. You can set custom amounts, validity periods, and even schedule when vouchers become usable.

---

## ✅ Key Features

### 1. **Mandatory Phone Number**
- Phone number is **REQUIRED** for all voucher awards
- Supports formats: `07XXXXXXXX`, `01XXXXXXXX`, or `+254XXXXXXXXX`
- System automatically normalizes phone numbers

### 2. **Optional Email**
- Email is optional but recommended for better customer identification
- If user exists in system, voucher auto-links to their account

### 3. **Custom Amount**
- Set any amount (e.g., KES 500, 1000, 5000)
- No restrictions - fully customizable

### 4. **Validity Period Control**
- **validityDays**: Number of days voucher is valid (default: 90 days)
- **fixedExpiryDate**: Specific date when voucher expires
- **validFrom**: (NEW!) Date when voucher becomes usable

### 5. **Usage Date Range**
- **validFrom**: Schedule voucher to become active on a future date
- Example: Award voucher today that only becomes usable on Black Friday
- Perfect for promotional campaigns

---

## 📡 API Endpoint

**POST** `/api/vouchers/admin/issue`

### Authentication Required
- Admin or Superadmin role required
- Include JWT token in `Authorization: Bearer <token>` header

---

## 📝 Request Body Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `recipientName` | string | ✅ **Yes** | Full name of recipient |
| `recipientPhone` | string | ✅ **Yes** | Phone number (07XX, 01XX, or +254) |
| `recipientEmail` | string | ❌ No | Email address (recommended) |
| `initialValue` | number | ✅ **Yes** | Voucher amount in KES (e.g., 500) |
| `applicableScope` | string | ❌ No | `all`, `fastfood`, `products`, `services` (default: `all`) |
| `validityDays` | number | ❌ No | Days until expiry (default: 90) |
| `fixedExpiryDate` | string | ❌ No | ISO date string (e.g., "2024-12-31") |
| `validFrom` | string | ❌ No | ISO date when voucher becomes usable |
| `minOrderValue` | number | ❌ No | Minimum order amount to use voucher (default: 0) |
| `notes` | string | ❌ No | Internal notes / gift message |

---

## 🎯 Usage Examples

### Example 1: Basic Voucher Award
**Award KES 500 voucher to customer**

```json
POST /api/vouchers/admin/issue
{
  "recipientName": "John Kamau",
  "recipientPhone": "0712345678",
  "recipientEmail": "john@example.com",
  "initialValue": 500,
  "notes": "Welcome bonus for new customer"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Voucher COM-VIP-X7K9-M3P2 issued successfully to +254712345678!",
  "data": {
    "id": 123,
    "code": "COM-VIP-X7K9-M3P2",
    "recipientName": "John Kamau",
    "recipientPhone": "+254712345678",
    "initialValue": 500,
    "currentBalance": 500,
    "status": "active",
    "expiresAt": "2025-02-22T12:00:00.000Z",
    "usageNote": "This voucher is immediately usable"
  }
}
```

---

### Example 2: Black Friday Voucher (Scheduled)
**Award voucher today that only becomes usable on Black Friday**

```json
POST /api/vouchers/admin/issue
{
  "recipientName": "Jane Wanjiku",
  "recipientPhone": "+254722334455",
  "recipientEmail": "jane@example.com",
  "initialValue": 1000,
  "validFrom": "2024-11-29T00:00:00Z",
  "fixedExpiryDate": "2024-12-05T23:59:59Z",
  "applicableScope": "all",
  "notes": "Black Friday Special - Usable Nov 29 - Dec 5"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Voucher COM-VIP-H4N8-Q2R6 issued successfully to +254722334455!",
  "data": {
    "code": "COM-VIP-H4N8-Q2R6",
    "initialValue": 1000,
    "validFrom": "2024-11-29T00:00:00.000Z",
    "expiresAt": "2024-12-05T23:59:59.000Z",
    "status": "pending",
    "usageNote": "This voucher will become usable on 11/29/2024"
  }
}
```

---

### Example 3: FastFood Only Voucher
**Award KES 300 voucher for fast food orders only**

```json
POST /api/vouchers/admin/issue
{
  "recipientName": "Peter Omondi",
  "recipientPhone": "0733445566",
  "initialValue": 300,
  "applicableScope": "fastfood",
  "minOrderValue": 200,
  "validityDays": 30,
  "notes": "FastFood promotion - Min order KES 200"
}
```

---

### Example 4: Birthday Voucher
**Award voucher on customer's birthday**

```json
POST /api/vouchers/admin/issue
{
  "recipientName": "Mary Njeri",
  "recipientPhone": "0744556677",
  "recipientEmail": "mary@example.com",
  "initialValue": 500,
  "validFrom": "2024-12-15T00:00:00Z",
  "validityDays": 7,
  "notes": "🎉 Happy Birthday Mary! Enjoy KES 500 on us. Valid for 7 days from your birthday."
}
```

---

## 🔄 Voucher Status Flow

```
┌─────────────────┐
│   PENDING       │  ← If validFrom is in future
│ (Not yet usable)│
└────────┬────────┘
         │  (validFrom date reached)
         ↓
┌─────────────────┐
│   ACTIVE        │  ← Customer can use voucher
│  (Full balance) │
└────────┬────────┘
         │  (Partial redemption)
         ↓
┌─────────────────┐
│PARTIALLY        │  ← Some balance used
│REDEEMED         │
└────────┬────────┘
         │  (All balance used OR expired)
         ↓
┌─────────────────┐
│FULLY_REDEEMED   │
│   or EXPIRED    │
└─────────────────┘
```

---

## 📱 Customer Notifications

When you award a voucher, the system **automatically sends**:

### WhatsApp/SMS Notification
```
🎁 You received a Gift Voucher!

Hi John Kamau,
Comrades360 Administration sent you a voucher worth KES 500!

🔑 Voucher Code: COM-VIP-X7K9-M3P2
💰 Spending Balance: KES 500
📅 Valid Until: Feb 22, 2025

🛍️ How to redeem:
Shop on https://comrades360.shop and enter your code at checkout!
```

---

## 🛡️ Validation Rules

### Phone Number Validation
- ✅ Valid: `0712345678`, `0112345678`, `+254712345678`
- ❌ Invalid: `712345678`, `254712345678`, `071234` (too short)

### Date Validation
- `validFrom` must be **before** `expiresAt`
- If `validFrom` is in the future, status is set to `pending`
- Voucher automatically becomes `active` when `validFrom` date is reached

### Amount Validation
- Must be positive number
- No upper limit

---

## 🔍 How Customers Use Vouchers

### Method 1: At Checkout
1. Customer adds items to cart
2. Enters voucher code at checkout
3. System requests OTP to customer's phone
4. Customer enters OTP
5. Voucher discount applied

### Method 2: Guest Lookup Portal
Customers can check voucher balance:
```
POST /api/vouchers/lookup
{
  "code": "COM-VIP-X7K9-M3P2",
  "phone": "0712345678"
}
```

---

## 📊 Admin Management

### View All Vouchers
```
GET /api/vouchers/admin/all?page=1&limit=20&status=active
```

### Adjust Balance
```
POST /api/vouchers/admin/:id/adjust
{
  "newBalance": 300,
  "reason": "Customer complaint resolved"
}
```

### Extend Expiry
```
POST /api/vouchers/admin/:id/extend
{
  "additionalDays": 30
}
```

### Revoke Voucher
```
POST /api/vouchers/admin/:id/revoke
{
  "reason": "Fraudulent activity detected"
}
```

---

## 🎯 Use Cases

### 1. **Customer Appreciation**
Award vouchers to loyal customers on anniversaries

### 2. **Complaint Resolution**
Issue compensation vouchers for service issues

### 3. **Marketing Campaigns**
- Black Friday/Cyber Monday vouchers
- Birthday rewards
- Referral bonuses
- First-time customer incentives

### 4. **Event Promotions**
Award vouchers during events that become usable after the event

### 5. **Influencer Campaigns**
Give vouchers to influencers to distribute to their followers

---

## ⚠️ Important Notes

1. **Phone Number is Mandatory** - All vouchers must have a valid phone number
2. **Auto-Linking** - If phone/email matches existing user, voucher auto-links to their account
3. **OTP Verification** - Customers must verify phone ownership to redeem
4. **Date Ranges** - Use `validFrom` for scheduled voucher activation
5. **Notifications** - SMS/WhatsApp sent automatically on issue
6. **Audit Trail** - All voucher actions logged in redemption ledger

---

## 🚀 Quick Start

### 1. Issue a Simple Voucher
```bash
curl -X POST https://api.comrades360.shop/api/vouchers/admin/issue \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "recipientName": "John Doe",
    "recipientPhone": "0712345678",
    "initialValue": 500
  }'
```

### 2. Issue a Scheduled Voucher
```bash
curl -X POST https://api.comrades360.shop/api/vouchers/admin/issue \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "recipientName": "Jane Smith",
    "recipientPhone": "0722334455",
    "recipientEmail": "jane@example.com",
    "initialValue": 1000,
    "validFrom": "2024-12-25T00:00:00Z",
    "fixedExpiryDate": "2024-12-31T23:59:59Z",
    "notes": "Christmas Special"
  }'
```

---

## ✅ Summary

| Feature | Status |
|---------|--------|
| Award by Phone (Mandatory) | ✅ Implemented |
| Award by Email (Optional) | ✅ Implemented |
| Custom Amount | ✅ Implemented |
| Validity Period | ✅ Implemented |
| Scheduled Activation (`validFrom`) | ✅ **NEW!** |
| Scope Restriction | ✅ Implemented |
| Min Order Value | ✅ Implemented |
| Auto-Notification | ✅ Implemented |
| OTP Verification | ✅ Implemented |

---

## 🆘 Troubleshooting

### Error: "Phone number is mandatory"
- Ensure `recipientPhone` is included in request body
- Check phone format is valid Kenyan number

### Error: "Invalid validFrom date"
- Ensure `validFrom` is before `expiresAt`
- Use ISO 8601 date format

### Voucher Status Shows "pending"
- Check if `validFrom` date is in the future
- Voucher will automatically become `active` on that date

---

**Need Help?** Contact the development team or check the codebase:
- Controller: `/backend/modules/vouchers/controllers/voucher.controller.js`
- Service: `/backend/modules/vouchers/services/voucherService.js`
- Model: `/backend/modules/vouchers/models/Voucher.js`
