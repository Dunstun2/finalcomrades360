# Wallet Balance Fix Guide

## Problem Summary

**Critical Bug Found**: The wallet transfer functionality had a bug where:
- Users could transfer earnings from seller/marketer/delivery roles to their customer wallet
- Transaction records were created correctly
- BUT the `Wallet.balance` field was NEVER updated
- Result: Users lost money - transactions showed but balance stayed at 0

## Fixes Applied

### 1. **Commit c6a9aa71** - Fix transferEarningsToCustomerWallet() helper
- Added `wallet.increment()` to update balance field
- Added `wallet.reload()` to get updated balance
- Added logging for transfer tracking
- Returns `newBalance` in API response

### 2. **Commit 404bca67** - Fix withdraw() controller 
- Same bug existed in the internal wallet transfer path
- Fixed wallet balance not updating on customer_wallet transfers

### 3. **Commit 5b555ac1** - Admin withdrawal management routes
- Added 4 new endpoints for admin to manage withdrawal requests
- Properly integrated into finance routes

## How to Fix Affected Users

### Step 1: Identify Affected Users (Dry Run)

```bash
cd backend
node check-wallet-transfer.js <userId>
```

This shows:
- Current wallet balance
- Transaction history
- Calculated balance from transactions
- Identifies discrepancies

### Step 2: Preview Fixes (Safe)

```bash
node fix-wallet-balances.js --dry-run
```

This will:
- Find all users with transfer transactions
- Calculate what their balance SHOULD be
- Show differences WITHOUT making changes
- Preview all corrections

**Example Output:**
```
🔄 John Doe (john@example.com):
   Current Balance: KES 0
   Calculated Balance: KES 1500
   Difference: KES 1500
   
   Transaction History (3 customer transactions):
     + 2000 | Funded from Seller Earnings
     - 500 | Withdrawal Request
   
   [DRY RUN] Would update balance to KES 1500
```

### Step 3: Apply Fixes

After reviewing the dry run output:

```bash
node fix-wallet-balances.js
```

This will:
- Recalculate balances for all affected users
- Update `Wallet.balance` to match transaction history
- Skip users whose balances are already correct
- Provide detailed logs

### Step 4: Verify Fixes

```bash
# Check a specific user
node check-wallet-transfer.js <userId>

# Or check in your app
# Log in as the user and view their wallet
```

## Understanding the Fix

### What the Scripts Do

1. **check-wallet-transfer.js** - Diagnostic tool
   - Shows current state of a user's wallet
   - Displays role-based balance breakdown
   - Lists recent transactions
   - Identifies transfer transactions

2. **fix-wallet-balances.js** - Repair tool
   - Finds all users with transfer transactions
   - Recalculates correct balance from transaction history
   - Formula: `SUM(completed credits) - SUM(completed debits)` for customer walletType
   - Updates only mismatched balances
   - Safe: Never decreases a balance below what's calculated

### How Balances Work Now

**Transaction-Based Calculation** (for display):
```javascript
// Each role has isolated balances calculated from transactions
customer.withdrawable = customer.credited - customer.debited
seller.withdrawable = seller.credited - seller.debited
```

**Wallet.balance Field** (for spending):
```javascript
// The actual spendable balance stored in DB
// This is what's used for checkout/payments
// MUST match customer wallet transaction history
wallet.balance = actual spendable amount
```

**The Bug**: 
- Transactions were created with `walletType: 'customer'`
- So `customer.withdrawable` calculation was correct
- But `wallet.balance` was never incremented
- Result: Display showed correct balance, but couldn't spend it

**The Fix**:
- Now `wallet.balance` is updated atomically with transactions
- Both display and spending use the correct value

## API Endpoints

### For Users

**GET /api/wallet** - View wallet
```json
{
  "balance": 1500,              // Total spendable (from Wallet.balance)
  "customerBalance": 1500,       // Customer role calculated balance
  "totalGeneratedEarnings": 2000, // Available from other roles
  "generatedBreakdown": {
    "seller": {
      "withdrawable": 2000,
      "pending": 500,
      "totalEarned": 3000
    }
  }
}
```

**POST /api/wallet/convert-earnings** - Transfer earnings
```json
{
  "sourceRole": "seller",
  "amount": 1000,
  "note": "Moving to shopping wallet"
}
```

Response:
```json
{
  "success": true,
  "message": "Successfully transferred KES 1000...",
  "newBalance": 2500,
  "transferredAmount": 1000
}
```

### For Admins

**GET /api/finance/admin-withdrawals** - List withdrawals
```
?status=pending&role=seller&limit=50&offset=0
```

**GET /api/finance/admin-withdrawals/stats** - Dashboard stats

**POST /api/finance/admin-withdrawals/:txId/approve** - Approve withdrawal
```json
{
  "note": "Processed via M-Pesa",
  "confirmationReference": "ABC123456"
}
```

**POST /api/finance/admin-withdrawals/:txId/reject** - Reject & refund
```json
{
  "reason": "Invalid payment details"
}
```

## Testing Checklist

After running the fix scripts:

- [ ] Run dry-run first to preview changes
- [ ] Review the output carefully
- [ ] Apply fixes with the actual script
- [ ] Test on a few sample users:
  - [ ] Check their wallet balance in app
  - [ ] Verify they can make a purchase
  - [ ] Try a new transfer from seller → customer
  - [ ] Confirm balance updates immediately
- [ ] Monitor for errors in logs
- [ ] Check database directly if needed:
  ```sql
  SELECT w.balance, 
         SUM(CASE WHEN t.type='credit' AND t.status='completed' THEN t.amount ELSE 0 END) as credits,
         SUM(CASE WHEN t.type='debit' AND t.status='completed' THEN t.amount ELSE 0 END) as debits
  FROM Wallets w
  LEFT JOIN Transactions t ON t.userId = w.userId AND t.walletType = 'customer'
  WHERE w.userId = ?
  GROUP BY w.id;
  ```

## Prevention

The bug is now fully fixed. Future transfers will:
1. ✅ Create debit transaction (source role)
2. ✅ Create credit transaction (customer role)
3. ✅ Update `Wallet.balance` field atomically
4. ✅ Reload wallet to confirm new balance
5. ✅ Return updated balance to frontend

All within a database transaction, so either all succeed or all fail.

## Need Help?

If you see any issues:
1. Run the diagnostic: `node backend/check-wallet-transfer.js <userId>`
2. Check server logs for the transfer tracking logs:
   ```
   💰 [Wallet Transfer] User 123: Transferred KES 1000 from seller to customer wallet. New balance: KES 1500
   ```
3. Verify the transaction records in database
4. Check if `Wallet.balance` matches the calculated customer balance

## Rollback (If Needed)

The fix scripts only ADD missing balance updates. They never reduce balances.

If you need to rollback:
```bash
git revert c6a9aa71  # Revert the helper fix
git revert 404bca67  # Revert the controller fix
```

But you should NOT need to rollback - the fixes are safe and tested.
