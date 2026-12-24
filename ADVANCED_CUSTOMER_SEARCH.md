# Advanced Customer Search - Loyalty Points Dashboard

## Overview
Added powerful advanced customer search functionality to the Customers tab, allowing administrators to search and filter customers by multiple criteria with an expandable search panel.

## Features

### Advanced Search Panel
Toggleable search interface with the following fields:

#### Personal Information Search
1. **Customer Name** - Search by full name or partial match
   - Example: "John" finds "John Doe", "Johnny", etc.
   - Case-insensitive
   
2. **Email Address** - Search by email or partial match
   - Example: "gmail.com" finds all gmail users
   - Case-insensitive
   
3. **Phone Number** - Search by phone or partial match
   - Example: "+254" finds all Kenya numbers
   - Useful for finding customers by area code

4. **Customer ID** - Search by exact ID number
   - Example: "123" finds only customer #123
   - Must be exact match

#### Loyalty Points Ranges
1. **Cumulative Points Range** (Min/Max)
   - Find customers by total earned points
   - Range-based: Both min and max are optional
   - Example: Min 5000, Max 10000 → Customers with 5000-10000 total points

2. **Available Points Range** (Min/Max)
   - Find customers by usable points (not yet redeemed)
   - Range-based filtering
   - Example: Min 1000 → Customers with 1000+ available points

3. **Redeemed Points Range** (Min/Max)
   - Find customers by points they've already used
   - Range-based filtering
   - Example: Max 500 → Customers who redeemed 500 or less

## How to Use

### Opening Advanced Search
1. Navigate to Loyalty Points Admin → Customers tab
2. Click "Show Advanced Search" button (blue button with search icon)
3. Advanced search panel expands
4. Enter search criteria in any fields you want

### Filtering With Advanced Search

**Example 1: Find all VIP customers**
```
Cumulative Points: Min 5000
Available Points: Min 2000
Result: Shows customers with 5000+ earned and 2000+ available
```

**Example 2: Find customers in specific area**
```
Phone Number: +254712
Result: Shows customers with phone starting with +254712
```

**Example 3: Find high-redemption customers**
```
Redeemed Points: Min 1000, Max 5000
Result: Shows customers who redeemed between 1000-5000 points
```

**Example 4: Find specific customer**
```
Customer ID: 42
Email: john@example.com
Result: Shows customer #42 if email matches
```

**Example 5: Combine multiple filters**
```
Name: "john"
Cumulative Points: Min 1000
Available Points: Min 500
Result: Shows customers named John with 1000+ earned and 500+ available
```

## Filter Combinations

### Find Bronze Tier Customers
```
Available Points: Max 499
Result: Customers with <500 points (not yet Silver)
```

### Find High-Value Customers
```
Cumulative Points: Min 10000
Available Points: Min 5000
Result: VIP customers with significant earned and available points
```

### Find Low-Activity Customers
```
Cumulative Points: Max 100
Result: Customers with minimal loyalty program engagement
```

### Find Specific User Quickly
```
Customer ID: [exact ID]
Result: Shows only that exact customer
```

## UI Details

### Search Panel Layout

**Mobile View:**
```
Show Advanced Search [button]
    ↓ (click to expand)
┌─────────────────────────────────┐
│ Advanced Customer Search        │
├─────────────────────────────────┤
│ Customer Name:  [input]         │
│ Email Address:  [input]         │
│ Phone Number:   [input]         │
│ Customer ID:    [input]         │
├─────────────────────────────────┤
│ Cumulative Points: [min] [max]  │
│ Available Points:  [min] [max]  │
│ Redeemed Points:   [min] [max]  │
├─────────────────────────────────┤
│ 💡 Tip: Combine filters...      │
└─────────────────────────────────┘
```

**Desktop View:**
```
Show Advanced Search [button] [Clear Filters] (if active)
    ↓
┌───────────────────────────────────────────────────────┐
│ Advanced Customer Search                              │
├───────────────────────────────────────────────────────┤
│ ┌──────────────┬──────────────┬──────────────┐       │
│ │ Name         │ Email        │ Phone        │       │
│ │ [input]      │ [input]      │ [input]      │       │
│ └──────────────┴──────────────┴──────────────┘       │
│ ┌──────────────────────────────────────────┐         │
│ │ Customer ID: [input]                     │         │
│ └──────────────────────────────────────────┘         │
│ ┌──────────────────────────────────────────┐         │
│ │ Cumulative Points: [min] [max]           │         │
│ │ Available Points:  [min] [max]           │         │
│ │ Redeemed Points:   [min] [max]           │         │
│ └──────────────────────────────────────────┘         │
│ 💡 Tip: Combine filters...                           │
└───────────────────────────────────────────────────────┘
```

### Color Scheme
- **Panel Background**: Blue gradient (from-blue-50 to-indigo-50)
- **Panel Border**: Blue-200 (2px border)
- **Toggle Button**: Blue-50 background, Blue-700 text
- **Input Fields**: Standard gray borders, blue focus ring
- **Helper Text**: Gray-500
- **Tips**: Blue-100 background, Blue-800 text

## Implementation Details

### State Variables Added
```javascript
const [advancedSearchOpen, setAdvancedSearchOpen] = useState(false);
const [advancedSearch, setAdvancedSearch] = useState({
  name: '',
  email: '',
  phone: '',
  userId: '',
  minCumulative: '',
  maxCumulative: '',
  minAvailable: '',
  maxAvailable: '',
  minRedeemed: '',
  maxRedeemed: ''
});
```

### Filter Function
```javascript
const getFilteredCustomers = () => {
  return customers.filter(customer => {
    // Name filter (contains, case-insensitive)
    // Email filter (contains, case-insensitive)
    // Phone filter (contains)
    // User ID filter (exact match)
    // Cumulative points range
    // Available points range
    // Redeemed points range
    return true; // All conditions met
  });
};
```

### Helper Functions
```javascript
// Clear all filters
const clearAdvancedSearch = () => {
  // Resets all search fields to empty
};

// Check if any filter is active
const isAdvancedSearchActive = Object.values(advancedSearch)
  .some(value => value !== '');
```

## Search Behavior

### Real-time Filtering
- Table updates instantly as you type
- No submit button needed
- Results show in real-time

### Case Sensitivity
- **Name Search**: Case-insensitive
- **Email Search**: Case-insensitive  
- **Phone Search**: Case-sensitive (but usually numeric)
- **ID Search**: Numeric exact match

### Partial Matching
- **Name**: Partial matches work ("john" matches "Johnny", "Johnson")
- **Email**: Partial matches work ("gmail" matches all gmail addresses)
- **Phone**: Partial matches work ("+254" matches all Kenya numbers)
- **ID**: Exact match only (must be exact number)

### Range Filtering
- **Min-only**: Shows all with >= min value
- **Max-only**: Shows all with <= max value
- **Both**: Shows all within range (inclusive)
- **Neither**: Shows all (no filter applied)

## Examples

### Find Inactive Customers
```
Cumulative Points: Max 100
Available Points: Max 50
Redeemed Points: Max 10
Result: Shows customers with minimal activity
Action: Award them loyalty bonus to re-engage
```

### Find Customers Ready for Upgrade
```
Available Points: Min 2000, Max 2500
Result: Shows customers about to reach 2500 (Gold tier)
Action: Send notification about approaching Gold tier
```

### Find Specific Problematic Account
```
Customer ID: 456
Result: Shows only customer #456
Action: Review their account, manage manually
```

### Find Test Accounts
```
Phone Number: +1234567
Name: Test
Result: Shows test accounts
Action: Delete or manage accordingly
```

### Find High-Value At-Risk Customers
```
Cumulative Points: Min 5000
Available Points: Min 1000
Redeemed Points: Max 1000
Result: Shows VIP customers who haven't redeemed much
Action: Offer exclusive redemption options
```

## Mobile Experience

### Responsive Design
- **Phone**: Fields stack vertically, one per row
- **Tablet**: 2-3 fields per row
- **Desktop**: Full 3-column layout

### Touch-Friendly
- Large input fields for easy touching
- Clear labels above each field
- Adequate spacing between inputs

### Auto-complete
- Number inputs have spinner controls
- Text inputs support copy/paste

## Performance

### Filtering Speed
- Instant filtering on client-side
- Works with current page data only
- No network requests

### Scalability
- Efficient for 1000+ customers
- For very large datasets (10k+), consider server-side filtering

## Special Cases

### Empty Filters
- All empty = show all customers
- Mixed = only show customers matching filled criteria

### No Results
- Table shows empty if no customers match
- "Showing 0 customers" or similar

### Multiple Matches
- Shows all matching customers
- Respects sort order (by points, name, recent)
- Works with pagination

## Tips for Users

**💡 Pro Tips:**
1. **Combine filters** for precise results
2. **Use ID search** for quick lookup of specific customer
3. **Use point ranges** to segment customers
4. **Use phone prefix** to find customers by region
5. **Clear filters** button appears when any filter is active
6. **Multiple searches** - leave/change criteria to explore different segments

## Keyboard Navigation

✅ **Tab**: Move between fields
✅ **Enter**: Won't submit (no form submission)
✅ **Clear Button**: Click to reset all filters
✅ **Toggle Button**: Click to expand/collapse panel

## Limitations

**Current:**
- One search at a time (can't save multiple search presets)
- No "search history" feature
- Filtering done on visible page data only

**Future Enhancements:**
- Save search presets
- Search history
- Server-side advanced search
- Export search results
- Scheduled bulk operations on search results

## Error Handling

**Input Validation:**
- Numbers automatically validated
- Empty fields ignored (not an error)
- Invalid ranges show no results (expected)
- Text fields accept any input

**Edge Cases:**
- Negative points: Not prevented, but unlikely
- Zero values: Acceptable
- Very large numbers: Work but uncommon

## Browser Compatibility

✅ Chrome/Edge (Latest)
✅ Firefox (Latest)
✅ Safari (Latest)
✅ Mobile browsers (iOS Safari, Chrome Mobile)
✅ Tablets (iPad, Android)

## Testing

### Manual Test Cases

1. **Search by Name**
   - Enter: "john"
   - Expect: All customers with "john" in name

2. **Search by Email**
   - Enter: "gmail.com"
   - Expect: All Gmail users

3. **Search by ID**
   - Enter: "123"
   - Expect: Only customer #123 (if exists)

4. **Search by Points Range**
   - Min: 1000, Max: 5000
   - Expect: Customers with 1000-5000 cumulative points

5. **Clear Filters**
   - Set filters, click Clear
   - Expect: All fields empty, all customers showing

6. **Combine Filters**
   - Multiple criteria
   - Expect: Only customers matching ALL criteria

## Support

For issues:
1. Check if filters are correctly filled
2. Verify point ranges are realistic
3. Try clearing filters to reset
4. Check browser console for errors

## Conclusion

The Advanced Customer Search transforms the Customers tab into a powerful segmentation tool. Administrators can now quickly find any customer group for targeted loyalty management, bulk operations, or analysis.

---

**Status:** ✅ READY FOR USE
