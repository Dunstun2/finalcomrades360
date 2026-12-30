const { FastFoodReview, User, FastFood } = require('../../../database/models.registry');
const {
    hasDeliveredOrderForItem,
    recalculateFastFoodRating
} = require('../../../utils/reviewHelpers');

const serializeFastFoodReview = (review) => {
    const plain = review.get ? review.get({ plain: true }) : review;
    const author = review.User || review.user || plain.User || plain.user || null;
    const targetItem = review.FastFood || review.fastFood || plain.FastFood || plain.fastFood || null;

    return {
        ...plain,
        itemType: 'fastfood',
        userName: author?.name || author?.username || plain.userName || null,
        userEmail: author?.email || plain.userEmail || null,
        profileImage: author?.profileImage || plain.profileImage || null,
        itemName: targetItem?.name || plain.itemName || null
    };
};

exports.createReview = async (req, res) => {
    try {
        const { fastFoodId, rating, comment, reviewText, orderId } = req.body;
        const userId = req.user.id;
        const numericFastFoodId = Number(fastFoodId);
        const numericRating = Number(rating);

        if (!Number.isFinite(numericFastFoodId) || numericFastFoodId <= 0 || !Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
            return res.status(400).json({ success: false, message: 'Valid rating (1-5) and Fast Food ID are required.' });
        }

        const fastFood = await FastFood.findByPk(numericFastFoodId, { attributes: ['id', 'name'] });
        if (!fastFood) {
            return res.status(404).json({ success: false, message: 'Fast Food item not found.' });
        }

        const deliveredEligible = await hasDeliveredOrderForItem({
            userId,
            itemType: 'fastfood',
            itemId: numericFastFoodId,
            orderId
        });

        if (!deliveredEligible) {
            return res.status(403).json({
                success: false,
                message: 'You can only review meals from orders that have been delivered.'
            });
        }

        const cleanComment = comment !== undefined ? String(comment).trim() : String(reviewText || '').trim();
        const roundedRating = Math.round(numericRating);

        const existing = await FastFoodReview.findOne({ where: { userId, fastFoodId: numericFastFoodId } });
        if (existing) {
            const wasApproved = existing.status === 'approved';
            existing.rating = roundedRating;
            existing.comment = cleanComment;
            existing.status = 'pending';
            await existing.save();

            if (wasApproved) {
                await recalculateFastFoodRating(numericFastFoodId);
            }

            return res.status(200).json({
                success: true,
                message: 'Your review has been updated and submitted for approval.',
                data: serializeFastFoodReview(existing)
            });
        }

        const review = await FastFoodReview.create({
            userId,
            fastFoodId: numericFastFoodId,
            rating: roundedRating,
            comment: cleanComment,
            status: 'pending'
        });

        res.status(201).json({
            success: true,
            message: 'Review submitted for approval.',
            data: serializeFastFoodReview(review)
        });
    } catch (error) {
        console.error('Create Review Error:', error);
        res.status(500).json({ success: false, message: 'Failed to submit review.' });
    }
};

exports.getMyReviews = async (req, res) => {
    try {
        const reviews = await FastFoodReview.findAll({
            where: { userId: req.user.id },
            include: [{ model: FastFood, attributes: ['id', 'name', 'mainImage'] }],
            order: [['updatedAt', 'DESC']]
        });

        res.json({ success: true, data: reviews.map((review) => serializeFastFoodReview(review)) });
    } catch (error) {
        console.error('Get My FastFood Reviews Error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch your reviews.' });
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

        res.json({ success: true, data: reviews.map((review) => serializeFastFoodReview(review)) });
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

        res.json({ success: true, data: reviews.map((review) => serializeFastFoodReview(review)) });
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
                { model: User, attributes: ['id', 'name', 'username', 'email', 'profileImage'] },
                { model: FastFood, attributes: ['id', 'name', 'vendor', 'mainImage'] }
            ],
            order: [['createdAt', 'DESC']]
        });

        res.json({ success: true, data: reviews.map((review) => serializeFastFoodReview(review)) });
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
        await recalculateFastFoodRating(review.fastFoodId);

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

        const fastFoodId = review.fastFoodId;
        await review.destroy();
        await recalculateFastFoodRating(fastFoodId);

        res.json({ success: true, message: 'Review deleted' });
    } catch (error) {
        console.error('Delete Review Error:', error);
        res.status(500).json({ success: false, message: 'Failed to delete review' });
    }
};
