const express = require('express');
const router = express.Router();
const {
    getAllFastFoods,
    getFastFoodCounts,
    getFastFoodById,
    createFastFood,
    updateFastFood,
    deleteFastFood,
    getVendorFastFoods,
    getDeletedFastFoods,
    restoreFastFood,
    permanentlyDeleteFastFood,
    toggleFastFoodBoost,
    toggleFastFoodFeature
} = require('../controllers/controller');

// Import authentication middleware if needed
const { auth: protect, authorize, optionalAuth, checkSellerProfile } = require('../../../middleware/auth');

const { uploadProductMedia } = require('../../../config/multer');
const { compressUploadedImages } = require('../../../utils/imageCompression');

// Configure upload middleware for fast food
const uploadFastFood = uploadProductMedia.fields([
    { name: 'mainImage', maxCount: 1 },
    { name: 'galleryImages', maxCount: 5 }
]);

// Route for true database meal counts (All, Ready to Eat, Prepared on Order)
router.get('/counts', optionalAuth, getFastFoodCounts);

router.route('/')
    .get(optionalAuth, getAllFastFoods)
    .post(protect, checkSellerProfile, uploadFastFood, compressUploadedImages, createFastFood);

// --- VENDOR ROUTES ---
router.get('/vendor/me', protect, getVendorFastFoods);
router.get('/vendor/:vendorId', protect, getVendorFastFoods);

// --- RECYCLE BIN ROUTES ---
router.get('/deleted', protect, getDeletedFastFoods);
router.post('/restore/:id', protect, restoreFastFood);
router.delete('/permanent/:id', protect, permanentlyDeleteFastFood);

// --- REVIEWS ---
const {
    createReview,
    getMyReviews,
    getPublicReviews,
    getVendorReviews,
    getAllReviews,
    updateReviewStatus,
    deleteReview
} = require('../controllers/review.controller');

// Public: Get reviews for item
router.get('/reviews/item/:fastFoodId', getPublicReviews);

// Protected: Get reviews submitted by the current user
router.get('/reviews/my', protect, getMyReviews);

// Vendor: Get reviews for vendor's fastfood items
router.get('/reviews/vendor/:vendorId', protect, getVendorReviews);

// Protected: Submit review
router.post('/reviews', protect, createReview);

// Admin: Manage Reviews
router.get('/reviews/admin/all', protect, authorize('admin', 'superadmin', 'super_admin'), getAllReviews);
router.put('/reviews/admin/:id', protect, authorize('admin', 'superadmin', 'super_admin'), updateReviewStatus);
router.delete('/reviews/admin/:id', protect, authorize('admin', 'superadmin', 'super_admin'), deleteReview);


// --- PLATFORM CONFIG (HERO SETTINGS) ---
const { getConfig, updateConfig } = require('../../platform/controllers/config.controller');

// Public: Get Hero Config
router.get('/config/:key', optionalAuth, getConfig);

// Admin/Super Admin: Update Config
router.post('/config/:key', protect, authorize('admin', 'super_admin', 'superadmin'), updateConfig);


// --- WORKER MANAGEMENT (must be before /:id wildcard) ---
const workerController = require('../controllers/workerController');

// Seller: Manage Workers
router.post('/workers', protect, checkSellerProfile, workerController.createWorker);
router.get('/workers', protect, checkSellerProfile, workerController.getSellerWorkers);
router.get('/workers/all', protect, authorize('admin', 'super_admin', 'superadmin'), workerController.getSellerWorkers); // Admin: All workers
router.put('/workers/:workerId', protect, checkSellerProfile, workerController.updateWorker);
router.delete('/workers/:workerId', protect, checkSellerProfile, workerController.deleteWorker);

// Worker: Dashboard & Orders
router.get('/worker/dashboard', protect, workerController.getWorkerDashboard);
router.get('/worker/orders', protect, workerController.getWorkerOrders);
router.post('/worker/orders/:orderItemId/accept', protect, workerController.acceptOrder);
router.post('/worker/orders/:orderItemId/packed', protect, workerController.markOrderPacked);
router.patch('/worker/:fastFoodId/availability', protect, workerController.toggleFastFoodAvailability);


// --- PICKUP POINTS (must be before /:id wildcard) ---
const {
    getPickupPoints,
    getAdminPickupPoints,
    createPickupPoint,
    updatePickupPoint,
    deletePickupPoint
} = require('../controllers/pickupPoint.controller');

// Public: Get active pickup points
router.get('/pickup-points/list', getPickupPoints);

// Admin: Manage Pickup Points
router.get('/pickup-points/admin/all', protect, authorize('admin', 'superadmin'), getAdminPickupPoints);
router.post('/pickup-points', protect, authorize('admin', 'superadmin'), createPickupPoint);
router.put('/pickup-points/:id', protect, authorize('admin', 'superadmin'), updatePickupPoint);
router.delete('/pickup-points/:id', protect, authorize('admin', 'superadmin'), deletePickupPoint);


// --- ITEM-SPECIFIC ROUTES (/:id wildcard - must be LAST) ---
router.put('/:id/boost', protect, toggleFastFoodBoost);
router.put('/:id/feature', protect, toggleFastFoodFeature);
router.get('/:fastFoodId/workers', protect, checkSellerProfile, workerController.getFastFoodWorkers);

router.route('/:id')
    .get(optionalAuth, getFastFoodById)
    .put(protect, checkSellerProfile, uploadFastFood, compressUploadedImages, updateFastFood)
    .patch(protect, updateFastFood)
    .delete(protect, deleteFastFood);


module.exports = router;
