# Worker Assignment - Existing User Feature

## Overview
Enhanced the FastFood Worker Management modal to allow sellers to assign existing system users as workers, in addition to creating new worker profiles manually.

## Feature Description
Sellers can now:
1. **Search and select existing users** from the system by name, email, or phone number
2. **Create new worker profiles** manually (original behavior)
3. Toggle between both modes with a checkbox

## Implementation

### Frontend Changes

#### 1. FastFoodWorkerManagement.jsx
**Location:** `frontend/src/modules/seller/components/FastFoodWorkerManagement.jsx`

**New States:**
```javascript
const [useExistingUser, setUseExistingUser] = useState(false);
const [searchQuery, setSearchQuery] = useState('');
const [searchResults, setSearchResults] = useState([]);
const [searchLoading, setSearchLoading] = useState(false);
const [selectedUser, setSelectedUser] = useState(null);
```

**New Form Data Field:**
```javascript
userId: null // For existing user assignment
```

**New Functions:**
- `searchUsers(query)` - Searches users via API with debouncing (500ms)
- `handleSelectUser(user)` - Selects a user from search results
- Automatic population of name, phone, and email when user is selected

**UI Features:**
1. **Toggle Checkbox:** "🔍 Assign an existing system user as worker"
2. **Search Interface:**
   - Input field with "Search by name, email, or phone..." placeholder
   - Loading spinner during search
   - Dropdown with search results showing:
     - Avatar with initial
     - User name
     - Email
     - Phone number
3. **Selected User Display:**
   - Green badge showing selected user info
   - Clear selection button (X)
   - Confirmation message
4. **Conditional Form Fields:**
   - Manual input fields (name, phone, email) disabled when existing user selected
   - Fields auto-populated from selected user's data

### Backend Changes

#### 1. User Search Endpoint
**Location:** `backend/modules/users/controllers/controller.js`

**New Function:**
```javascript
const searchUsers = async (req, res, next) => {
  // Searches by name, username, email, or phone
  // Returns max 15 results ordered by name
  // Requires minimum 2 characters
}
```

**API Endpoint:**
- **Route:** `GET /api/users/search?q={query}`
- **Auth:** Required (any authenticated user)
- **Response:**
```json
{
  "success": true,
  "users": [
    {
      "id": 123,
      "name": "John Doe",
      "username": "johndoe",
      "email": "john@example.com",
      "phone": "+254712345678",
      "phoneNumber": "0712345678",
      "role": "customer",
      "profileImage": "..."
    }
  ],
  "count": 1
}
```

**Search Logic:**
- Case-insensitive LIKE search across:
  - `name`
  - `username`
  - `email`
  - `phone` (with Kenyan phone normalization)
- Limit: 15 results
- Order: Alphabetical by name

#### 2. Worker Assignment Controller Update
**Location:** `backend/modules/fastfood/controllers/workerController.js`

**Updated Function:** `createWorker()`

**New Logic:**
```javascript
if (userId) {
  // Existing user assignment path
  // 1. Fetch user by ID
  // 2. Validate user exists
  // 3. Use user's actual data (name, phone, email)
  // 4. Check if already assigned to this fastfood
  // 5. Create worker assignment
} else {
  // Original manual creation path
  // 1. Validate phone required
  // 2. Check existing by phone
  // 3. Find or create user account
  // 4. Create worker assignment
}
```

**Request Body:**
```javascript
{
  "fastFoodId": 123,
  "userId": 456, // NEW: Optional - for existing user
  "name": "John Doe", // Required if userId not provided
  "phone": "+254712345678", // Required if userId not provided
  "email": "john@example.com", // Optional
  "notificationChannels": {...},
  "permissions": {...}
}
```

**Validation:**
- If `userId` provided:
  - User must exist
  - User cannot already be assigned to the same fastfood
- If `userId` NOT provided:
  - Phone number is required
  - Phone cannot already be assigned to same fastfood

#### 3. Routes Update
**Location:** `backend/modules/users/routes/index.js`

**New Route:**
```javascript
router.get('/search', auth, searchUsers);
```

## User Experience Flow

### Assigning Existing User:
1. Seller clicks "Add Worker" button
2. Checks "🔍 Assign an existing system user as worker" checkbox
3. Types user's name, email, or phone in search field
4. System shows matching users in dropdown after 500ms
5. Seller clicks desired user from results
6. User's info automatically fills the form
7. Seller selects fastfood item and sets permissions
8. Clicks "Assign Worker"
9. System creates worker assignment linked to existing user account

### Creating New Worker (Original):
1. Seller clicks "Add Worker" button
2. Leaves checkbox unchecked
3. Manually enters name, phone, and email
4. Selects fastfood item and sets permissions
5. Clicks "Assign Worker"
6. System creates new user account + worker assignment

## Benefits

### For Sellers:
- **Faster assignment** - No need to re-enter info for existing users
- **Accuracy** - Uses verified user data from system
- **Flexibility** - Can assign anyone already in the system
- **Reduced errors** - No duplicate phone number issues

### For Users:
- **Single account** - Same login works for customer and worker dashboards
- **Unified notifications** - All alerts in one account
- **Role flexibility** - Can be customer, seller, AND worker

### For Platform:
- **Data integrity** - Single source of truth for user info
- **Better tracking** - Activity across roles linked to one user
- **Reduced duplicates** - No accidental duplicate accounts

## Technical Details

### Debouncing:
- Search executes 500ms after user stops typing
- Prevents excessive API calls
- Improves performance

### Search Optimization:
- Phone normalization handles Kenyan formats (+254, 07, 254)
- Case-insensitive matching
- LIKE operator with wildcards for partial matches

### Data Auto-population:
- Name: `user.name || user.username`
- Phone: `user.phone || user.phoneNumber`
- Email: `user.email`

### Validation Hierarchy:
1. FastFood ownership (seller must own the item)
2. User existence (if userId provided)
3. Duplicate assignment check
4. Required fields (phone if manual entry)

## Files Modified

### Frontend:
1. `frontend/src/modules/seller/components/FastFoodWorkerManagement.jsx`

### Backend:
1. `backend/modules/users/controllers/controller.js` - Added searchUsers function
2. `backend/modules/users/routes/index.js` - Added GET /search route
3. `backend/modules/fastfood/controllers/workerController.js` - Updated createWorker to support userId

## Testing Scenarios

### Test 1: Search Existing User
1. Open worker assignment modal
2. Check "Assign existing user" checkbox
3. Type partial name/email/phone
4. Verify search results appear
5. Select a user
6. Verify fields auto-populate
7. Submit and verify worker created with userId link

### Test 2: Create New Worker (Original Flow)
1. Open worker assignment modal
2. Leave checkbox unchecked
3. Manually enter name, phone, email
4. Submit and verify worker + user account created

### Test 3: Prevent Duplicate Assignment
1. Assign user X to FastFood A
2. Try to assign same user X to FastFood A again
3. Verify error: "This user is already assigned to this fastfood item"

### Test 4: Search Edge Cases
- Search with < 2 characters → Error message
- Search with no results → "No users found" message
- Search with special characters → Handles gracefully
- Search Kenyan phone formats (+254, 07, 254) → All work

## Status: ✅ COMPLETE

All components have been implemented and are ready for testing:
- ✅ Frontend search UI with toggle
- ✅ Backend user search endpoint
- ✅ Backend worker controller updated
- ✅ Routes configured
- ✅ Debounced search with loading states
- ✅ Auto-population of user data
- ✅ Duplicate prevention
- ✅ Selected user display with clear option

## Next Steps (Optional Enhancements)

1. Add user avatar images in search results
2. Show user's current roles in search results
3. Add bulk worker assignment (multiple fastfoods at once)
4. Add worker invitation system (send SMS/email invitation)
5. Add worker role hierarchy (lead chef, assistant, etc.)
