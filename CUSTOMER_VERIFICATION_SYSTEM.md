# Customer Verification System - Implementation Guide

## Overview
Implemented a verification system for marketer-created customer accounts to prevent dummy accounts and ensure valid contact information.

## Key Features

### 1. **Pending Account Creation**
When a marketer adds a customer:
- Account is created immediately with `customerVerificationStatus: 'pending'`
- Verification token is generated (32-byte random hex)
- Expiry date is set to 30 days from creation
- Customer receives notification with verification link

### 2. **Verification Notification**
Customer receives:
- **Email/SMS** with verification link
- **Temporary password** for first login
- **30-day deadline** warning
- **Consequences** of not verifying (account deletion)

Template updated in:
- `backend/database/database.js` - SMS template
- `backend/utils/notificationHelpers.js` - Email/SMS sending logic

### 3. **Verification Process**
Customer clicks link → Verification page:
- **Valid token**: Account status changed to `verified`, token cleared, redirects to login
- **Expired token**: Shows expired message, account marked `expired`
- **Invalid token**: Shows error message

Endpoint: `POST /auth/verify-account`
Frontend: `frontend/src/modules/auth/pages/VerifyAccountPage.jsx`

### 4. **Automatic Cleanup**
Cron job runs daily at 1:00 AM:
- Finds accounts with `customerVerificationStatus` = `pending` or `expired`
- Checks if `customerVerificationExpiry` has passed
- Permanently deletes expired unverified accounts
- Logs deleted accounts for audit trail

Location: `backend/jobs/cleanupUnverifiedCustomers.js`
Scheduler: `backend/cron/scheduledTasks.js`

### 5. **Marketer Dashboard Integration**
My Customers table now shows verification status:
- ✅ **Verified** - Green badge
- ⏳ **Pending** - Amber badge with clock icon
- ❌ **Expired** - Red badge
- **—** - No verification required (self-registered)

## Database Changes

### User Model (`backend/modules/users/models/User.js`)
New fields added:
```javascript
customerVerificationStatus: {
  type: DataTypes.ENUM('pending', 'verified', 'expired', 'none'),
  defaultValue: 'none'
}
customerVerificationToken: {
  type: DataTypes.STRING,
  allowNull: true
}
customerVerificationExpiry: {
  type: DataTypes.DATE,
  allowNull: true
}
createdByMarketerId: {
  type: DataTypes.INTEGER,
  allowNull: true
}
```

## API Endpoints

### 1. Register Customer (Modified)
**Endpoint**: `POST /auth/register`

When `isMarketerRegistration: true` and authenticated marketer:
- Generates verification token
- Sets 30-day expiry
- Sets `customerVerificationStatus: 'pending'`
- Records `createdByMarketerId`
- Sends verification notification

### 2. Verify Account
**Endpoint**: `POST /auth/verify-account`

**Request**:
```json
{
  "token": "verification_token_here"
}
```

**Response** (Success):
```json
{
  "success": true,
  "message": "Your account has been verified successfully! You can now log in.",
  "user": {
    "id": 123,
    "name": "Customer Name",
    "email": "customer@example.com",
    "phone": "+254712345678"
  }
}
```

**Response** (Expired):
```json
{
  "success": false,
  "message": "Your verification link has expired. The account will be deleted within 24 hours..."
}
```

### 3. Resend Verification
**Endpoint**: `POST /auth/resend-verification` (Requires authentication)

Regenerates token and resends notification.

## Frontend Components

### Verification Page
**Path**: `/verify-account?token=...`
**Component**: `frontend/src/modules/auth/pages/VerifyAccountPage.jsx`

Features:
- Auto-verifies on page load
- Shows loading, success, expired, or error states
- Auto-redirects to login after successful verification
- Provides support contact links

### Marketer Dashboard
**Component**: `frontend/src/modules/dashboard/pages/MarketerDashboard.jsx`

Updates:
- Added "Verified" column to My Customers table
- Shows verification status badges
- Updated colspan for expanded customer orders (5 → 6)

## Testing Checklist

- [ ] Marketer creates customer → Customer receives verification email/SMS
- [ ] Customer clicks link → Account verified, redirects to login
- [ ] Customer ignores link for 31 days → Account deleted by cron job
- [ ] Customer clicks expired link → Shows expired message
- [ ] Customer clicks invalid token → Shows error message
- [ ] Marketer dashboard shows correct verification status badges
- [ ] Resend verification generates new token and sends notification
- [ ] Cron job logs deleted accounts properly

## Migration Notes

**IMPORTANT**: Run migration to add new fields to User table:
```sql
ALTER TABLE User ADD COLUMN customerVerificationStatus ENUM('pending', 'verified', 'expired', 'none') DEFAULT 'none';
ALTER TABLE User ADD COLUMN customerVerificationToken VARCHAR(255);
ALTER TABLE User ADD COLUMN customerVerificationExpiry DATETIME;
ALTER TABLE User ADD COLUMN createdByMarketerId INTEGER;
```

Or let Sequelize sync the model (ensure `alter: true` in sync config).

## Security Considerations

1. **Token Security**: 32-byte random hex tokens (highly secure)
2. **Expiry Enforcement**: Both backend validation and cron cleanup
3. **Marketer Authentication**: Only authenticated marketers can trigger verification flow
4. **Token Single-Use**: Token cleared after successful verification
5. **Hard Delete**: Expired accounts are permanently deleted (not soft-deleted)

## Future Enhancements

- Add resend verification button in marketer dashboard
- Send reminder notifications at 7 days and 1 day before expiry
- Allow admin to manually verify accounts
- Add verification analytics to marketer dashboard
- Implement phone number verification via SMS OTP before account creation

## Files Modified/Created

### Backend
- ✅ `backend/modules/users/models/User.js` - Added verification fields
- ✅ `backend/modules/auth/controllers/controller.js` - Registration + verification logic
- ✅ `backend/modules/auth/routes/index.js` - Added verification routes
- ✅ `backend/utils/notificationHelpers.js` - Updated notification template
- ✅ `backend/database/database.js` - Updated SMS template
- ✅ `backend/jobs/cleanupUnverifiedCustomers.js` - Created cleanup job
- ✅ `backend/cron/scheduledTasks.js` - Registered cleanup job

### Frontend
- ✅ `frontend/src/modules/auth/pages/VerifyAccountPage.jsx` - Created verification page
- ✅ `frontend/src/modules/dashboard/pages/MarketerDashboard.jsx` - Added verification status column

## Summary

The customer verification system successfully prevents dummy accounts by:
1. **Requiring verification** of email/phone before account becomes fully active
2. **Setting a deadline** (30 days) to incentivize prompt verification
3. **Auto-deleting** unverified accounts to keep database clean
4. **Providing visibility** to marketers on verification status
5. **Ensuring authenticity** by verifying customer contact information

This reduces fraud, improves data quality, and ensures marketers add real customers who actually want to use the platform.
