# Alert Dialog Replacement Guide

## Overview
This guide explains how to replace all `alert()` calls with the new `AlertDialog` component across all dashboards.

## Files Created

### 1. AlertDialog Component
**Location:** `frontend/src/shared/components/AlertDialog.jsx`

Reusable modal dialog with 4 types:
- `success` - Green with checkmark
- `error` - Red with X icon
- `warning` - Yellow with alert icon
- `info` - Blue with info icon

### 2. useAlert Hook
**Location:** `frontend/src/hooks/useAlert.js`

Custom hook for managing alert state easily.

## How to Replace Alerts in Any Component

### Step 1: Import Dependencies

```javascript
import AlertDialog from '@/shared/components/AlertDialog';
import useAlert from '@/hooks/useAlert';
```

### Step 2: Use the Hook

```javascript
function YourComponent() {
    const { alertState, showAlert, closeAlert } = useAlert();
    
    // Your existing code...
}
```

### Step 3: Replace alert() Calls

**Before:**
```javascript
alert('Profile saved successfully!');
alert('Error: ' + error.message);
```

**After:**
```javascript
showAlert('Profile saved successfully!', 'success');
showAlert('Error: ' + error.message, 'error');
```

**Syntax:**
```javascript
showAlert(message, type, title)
// message: string - The message to display
// type: 'success' | 'error' | 'warning' | 'info' (default: 'info')
// title: string (optional, auto-generated based on type)
```

### Step 4: Add AlertDialog to JSX

Add this at the bottom of your component's return statement (before closing tags):

```javascript
return (
    <div>
        {/* Your existing JSX */}
        
        <AlertDialog
            isOpen={alertState.isOpen}
            onClose={closeAlert}
            title={alertState.title}
            message={alertState.message}
            type={alertState.type}
        />
    </div>
);
```

## Complete Example

```javascript
import React, { useState } from 'react';
import AlertDialog from '@/shared/components/AlertDialog';
import useAlert from '@/hooks/useAlert';
import api from '@/shared/services/api';

export default function MyDashboard() {
    const { alertState, showAlert, closeAlert } = useAlert();
    const [loading, setLoading] = useState(false);

    const handleSave = async () => {
        try {
            setLoading(true);
            await api.post('/data/save', { /* data */ });
            showAlert('Data saved successfully!', 'success');
        } catch (error) {
            showAlert(error.response?.data?.message || 'Save failed', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm('Are you sure?')) return; // Keep confirms for now
        
        try {
            await api.delete('/data/123');
            showAlert('Deleted successfully', 'success');
        } catch (error) {
            showAlert('Delete failed: ' + error.message, 'error');
        }
    };

    return (
        <div>
            <h1>My Dashboard</h1>
            <button onClick={handleSave}>Save</button>
            <button onClick={handleDelete}>Delete</button>
            
            <AlertDialog
                isOpen={alertState.isOpen}
                onClose={closeAlert}
                title={alertState.title}
                message={alertState.message}
                type={alertState.type}
            />
        </div>
    );
}
```

## Files Already Updated

✅ `frontend/src/modules/seller/pages/SellerProfile.jsx`

## Files That Need Updating

### High Priority (Main Dashboards):
- [ ] `frontend/src/modules/users/pages/CustomerOverview.jsx`
- [ ] `frontend/src/modules/users/pages/UserManagement.jsx`
- [ ] `frontend/src/modules/admin/pages/AdminHeroPromotions.jsx`
- [ ] `frontend/src/modules/admin/pages/AdminConfig.jsx`
- [ ] `frontend/src/modules/services/pages/AdminServicesApproval.jsx`
- [ ] `frontend/src/modules/seller/pages/SellerHelp.jsx`
- [ ] `frontend/src/shared/pages/WarehouseManagement.jsx`
- [ ] `frontend/src/shared/pages/SystemRevenue.jsx`
- [ ] `frontend/src/shared/pages/SupportTickets.jsx`
- [ ] `frontend/src/shared/pages/RecycleBin.jsx`

### Medium Priority:
- [ ] `frontend/src/modules/admin/components/UserManagementComponents/UserReportsTab.jsx`
- [ ] `frontend/src/modules/users/components/WarehouseReceiptModal.jsx`
- [ ] `frontend/src/modules/admin/pages/AdminCustomOTPModal.jsx`
- [ ] `frontend/src/modules/admin/components/AdvancedScheduler.jsx`
- [ ] `frontend/src/modules/finance/pages/Earnings.jsx`
- [ ] `frontend/src/shared/pages/SharedLinks.jsx`
- [ ] `frontend/src/shared/pages/ReturnRequestPage.jsx`
- [ ] `frontend/src/shared/pages/WorkWithUs.jsx`
- [ ] `frontend/src/pages/public/ContactPage.jsx`

## Common Patterns

### Pattern 1: Success Message
```javascript
// Before
alert('Operation successful!');

// After
showAlert('Operation successful!', 'success');
```

### Pattern 2: Error Message
```javascript
// Before
alert('Error: ' + error.message);

// After
showAlert('Error: ' + error.message, 'error', 'Error');
```

### Pattern 3: Validation Warning
```javascript
// Before
alert('Please fill in all fields');

// After
showAlert('Please fill in all fields', 'warning', 'Missing Fields');
```

### Pattern 4: Information
```javascript
// Before
alert('This feature is coming soon');

// After
showAlert('This feature is coming soon', 'info', 'Information');
```

### Pattern 5: With Navigation After Success
```javascript
// Before
alert('Saved!');
navigate('/dashboard');

// After
showAlert('Saved!', 'success');
setTimeout(() => navigate('/dashboard'), 1500);
```

## Notes

- **window.confirm()** - Keep these for now, we'll create a ConfirmDialog separately
- **console.log/error** - Don't replace these, they're for debugging
- **toast notifications** - These are different from alerts, keep them

## Testing Checklist

After updating a file:
- [ ] Import statements are correct
- [ ] useAlert hook is initialized
- [ ] All alert() calls are replaced with showAlert()
- [ ] AlertDialog component is added to JSX
- [ ] Test success scenarios
- [ ] Test error scenarios
- [ ] Test validation scenarios
- [ ] Check mobile responsiveness

## Tips

1. Search for `alert(` in each file to find all occurrences
2. Replace one at a time to avoid mistakes
3. Test after each replacement
4. Use appropriate types (success, error, warning, info)
5. Add descriptive titles for better UX
6. For long error messages, consider formatting with line breaks

## Advanced: Auto-close on Success

```javascript
showAlert('Saved successfully!', 'success');
setTimeout(() => {
    closeAlert();
    navigate('/next-page');
}, 2000); // Close after 2 seconds
```

## Need Help?

If you encounter issues:
1. Check console for errors
2. Verify imports are correct
3. Ensure AlertDialog is rendered in JSX
4. Make sure alertState, showAlert, closeAlert are from useAlert hook

---

**Status:** In Progress
**Last Updated:** Implementation started with SellerProfile.jsx
**Next Steps:** Update CustomerOverview, UserManagement, AdminHeroPromotions
