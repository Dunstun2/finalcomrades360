/**
 * Checks if a seller's business profile is complete.
 * All business location fields and at least one selling preference are required.
 * Each enabled selling category must have its corresponding business name in businessNames.
 *
 * @param {Object} user The user object from AuthContext
 * @returns {Boolean} True if profile is fully complete
 */
export const isSellerProfileComplete = (user) => {
    if (!user) return false;

    // Required business location fields
    const requiredLocationFields = [
        'businessAddress',
        'businessCounty',
        'businessTown',
        'businessLandmark',
        'businessPhone',
        'businessLat',
        'businessLng'
    ];

    // All location fields must be present and non-empty
    const locationComplete = requiredLocationFields.every(field => {
        const val = user[field];
        if (val === undefined || val === null) return false;
        if (typeof val === 'string') return val.trim().length > 0;
        return true; // Numbers (Lat/Lng) are already checked for null/undefined
    });

    if (!locationComplete) return false;

    // At least one selling preference must be enabled
    const hasSellingPreference = user.sellsProducts || user.sellsFastFood || user.offersServices;
    if (!hasSellingPreference) return false;

    // Each enabled category must have its business name in businessNames
    const names = (user.businessNames && typeof user.businessNames === 'object')
        ? user.businessNames
        : {};

    if (user.sellsFastFood && (!names.kitchen || !String(names.kitchen).trim())) return false;
    if (user.sellsProducts && (!names.store || !String(names.store).trim())) return false;
    if (user.offersServices && (!names.service || !String(names.service).trim())) return false;

    return true;
};
