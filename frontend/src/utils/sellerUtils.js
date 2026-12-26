/**
 * Checks if a seller's business profile is complete.
 * All business fields and at least one selling preference are required.
 * 
 * @param {Object} user The user object from AuthContext
 * @returns {Boolean} True if all required business fields and at least one selling preference are set
 */
export const isSellerProfileComplete = (user) => {
    if (!user) return false;

    // Required business location fields
    const requiredFields = [
        'businessName',
        'businessAddress',
        'businessCounty',
        'businessTown',
        'businessLandmark',
        'businessPhone',
        'businessLat',
        'businessLng'
    ];

    // Check all business fields are complete
    const businessComplete = requiredFields.every(field => {
        const val = user[field];
        if (val === undefined || val === null) return false;
        if (typeof val === 'string') return val.trim().length > 0;
        // Coordinates (number) are already checked for null/undefined
        return true;
    });

    // Check at least one selling preference is enabled
    const hasSellingPreference = user.sellsProducts || user.sellsFastFood || user.offersServices;

    return businessComplete && hasSellingPreference;
};
