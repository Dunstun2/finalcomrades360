const { FastFoodReview, User, FastFood } = require('../../../database/models.registry');

exports.createReview = async (req, res) => {
    try {
        const { fastFoodId, rating, comment, reviewText } = req.body;
        const userId = req.user.id;
        const numericRating = Number(rating);

        if (!fastFoodId || !Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
            return res.status(400).json({ success: false, message: 'Valid rating (1-5) and Fast Food ID are required.' });
        }

        const fastFood = await FastFood.findByPk(fastFoodId, { attributes: ['id'] });
        if (!fastFood) {
            return res.status(404).json({ success: false, message: 'Fast Food item not found.' });
        }

        const review = await FastFoodReview.create({
            userId,
            fastFoodId,
            rating: Math.round(numericRating),
            comment: comment !== undefined ? comment : (reviewText || ''),
            status: 'pending' // Default to pending
        });

        res.status(201).json({ success: true, message: 'Review submitted for approval.', data: review });
    } catch (error) {
        console.error('Create Review Error:', error);
        res.status(500).json({ success: false, message: 'Failed to submit review.' });
    }
};

exports.getPublicReviews = async (req, res) => {
    try {
        const { fastFoodId } = req.params;
        const reviews = await FastFoodReview.findAll({
            where: { fastFoodId, status: 'approved' },
            include: [{ model: User, attributes: ['id', 'name', 'username', 'profileImage'] }],
            order: [['createdAt', 'DESC']]
        });

        res.json({ success: true, data: reviews });
    } catch (error) {
        console.error('Get Public Reviews Error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch reviews.' });
    }
};

// Vendor: Get reviews for this seller's fastfood items
exports.getVendorReviews = async (req, res) => {
    try {
        const paramVendor = req.params.vendorId;
        const targetVendorId = (!paramVendor || paramVendor === 'me') ? req.user.id : Number(paramVendor);
        const roleNorm = String(req.user?.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const rolesNorm = Array.isArray(req.user?.roles) ? req.user.roles.map(r => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '')) : [roleNorm];
        const isPrivileged = roleNorm === 'admin' || roleNorm === 'superadmin' || rolesNorm.includes('admin') || rolesNorm.includes('superadmin');

        if (!isPrivileged && String(targetVendorId) !== String(req.user.id)) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const reviews = await FastFoodReview.findAll({
            include: [
                { model: User, attributes: ['id', 'name', 'username', 'email'] },
                {
                    model: FastFood,
                    attributes: ['id', 'name', 'vendor'],
                    where: { vendor: targetVendorId },
                    required: true
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        res.json({ success: true, data: reviews });
    } catch (error) {
        console.error('Get Vendor Reviews Error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch vendor reviews.' });
    }
};

// Admin: Get all reviews (with filters)
exports.getAllReviews = async (req, res) => {
    try {
        const { status } = req.query;
        const where = {};
        if (status && status !== 'all') where.status = status;

        const reviews = await FastFoodReview.findAll({
            where,
            include: [
                { model: User, attributes: ['username', 'email'] },
                { model: FastFood, attributes: ['name'] }
            ],
            order: [['createdAt', 'DESC']]
        });

        res.json({ success: true, data: reviews });
    } catch (error) {
        console.error('Get All Reviews Error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch reviews.' });
    }
};

// Admin: Moderate Review
exports.updateReviewStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!['approved', 'rejected', 'pending'].includes(status)) {
            return res.status(400).json({ success: false, message: 'Invalid status.' });
        }

        const review = await FastFoodReview.findByPk(id);
        if (!review) {
            return res.status(404).json({ success: false, message: 'Review not found.' });
        }

        review.status = status;
        await review.save();

        res.json({ success: true, message: `Review ${status} successfully.` });
    } catch (error) {
        console.error('Update Review Status Error:', error);
        res.status(500).json({ success: false, message: 'Failed to update review status.' });
    }
};

exports.deleteReview = async (req, res) => {
    try {
        const { id } = req.params;
        const review = await FastFoodReview.findByPk(id);
        if (!review) return res.status(404).json({ success: false, message: 'Review not found' });

        await review.destroy();
        res.json({ success: true, message: 'Review deleted' });
    } catch (error) {
        console.error('Delete Review Error:', error);
        res.status(500).json({ success: false, message: 'Failed to delete review' });
    }
}
