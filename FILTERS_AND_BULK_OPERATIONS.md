# Filters and Bulk Operations - Loyalty Points Dashboard

## Overview
Added advanced filtering options and bulk operations to the Loyalty Points Admin dashboard for both Overview and Customers tabs.

## Features Added

### 1. Overview Tab - Top Users Table Filters

**Filter Options:**
- **Search by Name/Email** - Find users by their name or email address
- **Min Points** - Filter users with minimum points threshold
- **Max Points** - Filter users with maximum points threshold

**How to Use:**
1. Navigate to Loyalty Points Admin → Overview tab
2. Scroll to "Top 10 Users by Points" section
3. Use the filter fields to narrow down results
4. Table updates in real-time as you type

**Example:**
```
Search: "john"
Min Points: 1000
Max Points: 5000
Result: Shows only users named John with 1000-5000 points
```

### 2. Overview Tab - Recent Transactions Table Filters

**Filter Options:**
- **Transaction Type** - Filter by: All Types, Earned, Redeemed, Adjusted, Awarded
- **Min Amount** - Minimum transaction amount
- **Max Amount** - Maximum transaction amount
- **Date Range** - Filter by: All Time, Today, This Week, This Month

**How to Use:**
1. Navigate to Loyalty Points Admin → Overview tab
2. Scroll to "Recent Transactions" section
3. Use the filter dropdowns and input fields
4. Table shows filtered results (max 10 shown)

**Example:**
```
Type: Redeemed
Min Amount: 100
Max Amount: 500
Date Range: This Month
Result: Shows redemptions of 100-500 points from this month
```

### 3. Customers Tab - Bulk Operations

**Features:**
- **Select Individual Customers** - Checkbox next to each customer
- **Select All Customers** - Header checkbox to select/deselect all
- **Bulk Operations Panel** - Appears when customers are selected
- **Clear Selection** - Quick button to deselect all

**Bulk Actions Available:**
1. **Award Points** - Give points to multiple customers at once
2. **Adjust Points** - Add or subtract points from multiple customers

**How to Use:**
1. Navigate to Loyalty Points Admin → Customers tab
2. Check the checkbox next to customer(s) you want to modify
3. The "Bulk Operations" panel appears above the table
4. Select an action (Award or Adjust)
5. Enter points amount and optional reason
6. Click "Apply to All"
7. Operation runs for all selected customers

**Example Workflow:**
```
Step 1: Select 5 customers by checking their checkboxes
Step 2: Panel shows "5 customer(s) selected"
Step 3: Select Action: "Award Points"
Step 4: Enter Points: 100
Step 5: Enter Reason: "Holiday bonus"
Step 6: Click "Apply to All"
Result: All 5 customers receive 100 bonus points
Success message: "Bulk operation completed: 5/5 customers"
```

## State Variables Added

```javascript
const [topUsersFilters, setTopUsersFilters] = useState({ 
  search: '', 
  minPoints: '', 
  maxPoints: '' 
});

const [recentTxFilters, setRecentTxFilters] = useState({ 
  type: 'all', 
  minAmount: '', 
  maxAmount: '', 
  dateRange: 'all' 
});

const [selectedCustomers, setSelectedCustomers] = useState([]);

const [bulkOperation, setBulkOperation] = useState({ 
  action: '', 
  points: '', 
  reason: '' 
});
```

## Functions Added

### Filter Functions

#### `filteredTopUsers`
Filters the top users list based on search and point ranges.

```javascript
const filteredTopUsers = topUsers.filter(user => {
  const matchesSearch = user.name.toLowerCase().includes(topUsersFilters.search.toLowerCase()) ||
                       user.email.toLowerCase().includes(topUsersFilters.search.toLowerCase());
  const matchesMin = !topUsersFilters.minPoints || user.loyaltyPoints >= parseInt(topUsersFilters.minPoints);
  const matchesMax = !topUsersFilters.maxPoints || user.loyaltyPoints <= parseInt(topUsersFilters.maxPoints);
  return matchesSearch && matchesMin && matchesMax;
});
```

#### `filteredLedger`
Filters transactions based on type and amount ranges.

```javascript
const filteredLedger = ledger.filter(tx => {
  const typeMatch = recentTxFilters.type === 'all' || tx.transactionType === recentTxFilters.type;
  const minMatch = !recentTxFilters.minAmount || Math.abs(tx.amount) >= parseInt(recentTxFilters.minAmount);
  const maxMatch = !recentTxFilters.maxAmount || Math.abs(tx.amount) <= parseInt(recentTxFilters.maxAmount);
  return typeMatch && minMatch && maxMatch;
});
```

### Bulk Operation Functions

#### `handleSelectCustomer(customerId)`
Toggles individual customer selection.

```javascript
const handleSelectCustomer = (customerId) => {
  setSelectedCustomers(prev => 
    prev.includes(customerId) 
      ? prev.filter(id => id !== customerId)
      : [...prev, customerId]
  );
};
```

#### `handleSelectAllCustomers()`
Selects or deselects all visible customers.

```javascript
const handleSelectAllCustomers = () => {
  if (selectedCustomers.length === customers.length) {
    setSelectedCustomers([]);
  } else {
    setSelectedCustomers(customers.map(c => c.id));
  }
};
```

#### `handleBulkOperation()`
Executes the bulk operation on all selected customers.

```javascript
const handleBulkOperation = async () => {
  // Validation
  // Loop through selected customers
  // Apply action to each
  // Count successes
  // Show completion message
  // Clear selection
  // Refresh data
};
```

## UI Components

### Top Users Filter Panel
```jsx
<div className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-3">
  <p className="text-sm font-medium text-gray-700">Filters</p>
  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
    {/* Search input */}
    {/* Min points input */}
    {/* Max points input */}
  </div>
</div>
```

### Recent Transactions Filter Panel
```jsx
<div className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-3">
  <p className="text-sm font-medium text-gray-700">Filters</p>
  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
    {/* Type dropdown */}
    {/* Min amount input */}
    {/* Max amount input */}
    {/* Date range dropdown */}
  </div>
</div>
```

### Bulk Operations Panel
```jsx
{selectedCustomers.length > 0 && (
  <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
    {/* Selection count */}
    {/* Clear button */}
    {/* Action dropdown */}
    {/* Points input */}
    {/* Reason input */}
    {/* Apply button */}
  </div>
)}
```

### Customer Checkboxes
Added to both table header and each row:
```jsx
<input
  type="checkbox"
  checked={selectedCustomers.includes(customer.id)}
  onChange={() => handleSelectCustomer(customer.id)}
  className="rounded border-gray-300 cursor-pointer"
/>
```

## User Experience Improvements

✅ **Faster Data Discovery** - Filters help find specific users/transactions
✅ **Bulk Operations** - Save time managing multiple customers at once
✅ **Real-time Filtering** - Updates as you type/select
✅ **Clear Visual Feedback** - Selection count shown in blue panel
✅ **Easy Clear** - One-click deselect all button
✅ **Responsive** - Works on mobile and desktop
✅ **Progressive Disclosure** - Bulk panel only shows when needed

## Performance Considerations

**Client-side Filtering:**
- All filtering happens in the browser
- No additional API calls
- Instant results
- Works with current data set

**Bulk Operations:**
- API calls happen sequentially
- Success/failure tracked per customer
- Results summarized after completion
- Data refreshed once at the end

## Error Handling

**Filter Validation:**
- Empty filters are ignored
- Number inputs validated automatically
- Invalid ranges show no results

**Bulk Operations:**
- Validates selection exists
- Checks required fields (action, points)
- Tracks individual operation results
- Shows success count vs. total attempted

## Testing Checklist

### Overview Tab - Top Users Filters
- [ ] Search by name filters correctly
- [ ] Search by email filters correctly
- [ ] Min points filter works
- [ ] Max points filter works
- [ ] Combining filters works
- [ ] Table updates in real-time
- [ ] Clearing filters shows all users again

### Overview Tab - Recent Transactions Filters
- [ ] Type filter works for each option
- [ ] Min amount filter works
- [ ] Max amount filter works
- [ ] Date range filter works
- [ ] Combining filters works
- [ ] Table shows max 10 filtered results
- [ ] All filters together work correctly

### Customers Tab - Bulk Operations
- [ ] Individual checkbox selection works
- [ ] Select All checkbox works
- [ ] Deselect All works
- [ ] Clear Selection button works
- [ ] Bulk panel appears when customers selected
- [ ] Can select Award Points action
- [ ] Can select Adjust Points action
- [ ] Can enter points amount
- [ ] Can enter reason (optional)
- [ ] Apply to All button works
- [ ] Success message shows correct count
- [ ] All selected customers updated
- [ ] Data refreshes after operation
- [ ] Checkboxes clear after operation
- [ ] Works with partial selection

## Files Modified

`frontend/src/modules/admin/pages/LoyaltyPointsAdmin.jsx`

### Changes Made:
1. Added state variables for filters and bulk operations (5 new states)
2. Added filter functions for top users and transactions
3. Added bulk operation functions (select, select all, handle bulk)
4. Updated Overview tab tables with filter UI
5. Updated Customers table with checkboxes and bulk panel

## No Backend Changes
This feature uses existing API endpoints. All filtering and selection happens on the frontend.

## Future Enhancements

Possible improvements:
- Save filter presets
- Export filtered results to CSV
- Schedule bulk operations for later
- More transaction type filters
- Advanced date range picker
- Filter by loyalty tier
- Filter by redemption rate

## Technical Notes

**Client-side Filtering:**
- Filters are applied to already-loaded data
- For large datasets, consider server-side pagination/filtering
- Current implementation suitable for dashboards with <1000 records

**Bulk Operations:**
- Sequential API calls to maintain data consistency
- Could be optimized to batch requests if backend supports it
- Each operation tracked independently for reliability

**State Management:**
- Filters persist while on tab (cleared when changing tabs)
- Selection cleared after bulk operation
- Bulk panel conditionally rendered for better UX
