const { ProductReview, User, Product } = require('../../../database/models.registry');
const {
  hasDeliveredOrderForItem,
  recalculateProductRating
} = require('../../../utils/reviewHelpers');

const serializeReview = (review) => {
  const plain = review.get ? review.get({ plain: true }) : review;
  const author = review.user || review.User || plain.user || plain.User || null;
  const targetProduct = review.product || review.Product || plain.product || plain.Product || null;

  return {
    ...plain,
    itemType: 'product',
    userName: author?.name || author?.username || plain.userName || null,
    userEmail: author?.email || plain.userEmail || null,
    profileImage: author?.profileImage || plain.profileImage || null,
    itemName: targetProduct?.name || plain.itemName || null,
    sellerId: targetProduct?.sellerId || plain.sellerId || null
  };
};

exports.createReview = async (req, res) => {
  try {
    const productId = Number(req.body.productId || req.params.id);
    const { rating, comment, orderId } = req.body;
    const userId = req.user.id;
    const numericRating = Number(rating);

    if (!Number.isFinite(productId) || productId <= 0 || !Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ success: false, message: 'Valid rating (1-5) and Product ID are required.' });
    }

    const product = await Product.findByPk(productId, { attributes: ['id', 'name'] });
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }

    const deliveredEligible = await hasDeliveredOrderForItem({
      userId,
      itemType: 'product',
      itemId: productId,
      orderId
    });

    if (!deliveredEligible) {
      return res.status(403).json({
        success: false,
        message: 'You can only review products from orders that have been delivered.'
      });
    }

    const cleanComment = comment !== undefined ? String(comment).trim() : '';
    const roundedRating = Math.round(numericRating);

    const existing = await ProductReview.findOne({ where: { userId, productId } });
    if (existing) {
      const wasApproved = existing.status === 'approved';
      existing.rating = roundedRating;
      existing.comment = cleanComment;
      existing.status = 'pending';
      await existing.save();

      if (wasApproved) {
        await recalculateProductRating(productId);
      }

      return res.status(200).json({
        success: true,
        message: 'Your review has been updated and submitted for approval.',
        data: serializeReview(existing)
      });
    }

    const review = await ProductReview.create({
      userId,
      productId,
      rating: roundedRating,
      comment: cleanComment,
      status: 'pending'
    });

    res.status(201).json({
      success: true,
      message: 'Review submitted for approval.',
      data: serializeReview(review)
    });
  } catch (error) {
    console.error('Create Product Review Error:', error);
    res.status(500).json({ success: false, message: 'Failed to submit review.' });
  }
};

exports.getMyReviews = async (req, res) => {
  try {
    const reviews = await ProductReview.findAll({
      where: { userId: req.user.id },
      include: [
        { model: Product, as: 'product', attributes: ['id', 'name', 'coverImage'] }
      ],
      order: [['updatedAt', 'DESC']]
    });

    res.json({ success: true, data: reviews.map((review) => serializeReview(review)) });
  } catch (error) {
    console.error('Get My Product Reviews Error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch your reviews.' });
  }
};

exports.getPublicReviews = async (req, res) => {
  try {
    const { productId } = req.params;
    const reviews = await ProductReview.findAll({
      where: { productId, status: 'approved' },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'username', 'profileImage'] }],
      order: [['createdAt', 'DESC']]
    });

    res.json({ success: true, data: reviews.map((review) => serializeReview(review)) });
  } catch (error) {
    console.error('Get Product Public Reviews Error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch reviews.' });
  }
};

exports.getVendorReviews = async (req, res) => {
  try {
    const vendorIdParam = req.params.vendorId;
    const effectiveVendorId = vendorIdParam === 'me' ? req.user.id : parseInt(vendorIdParam, 10);

    if (vendorIdParam !== 'me' && !['admin', 'superadmin', 'super_admin'].includes(String(req.user.role).toLowerCase())) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    if (!effectiveVendorId || Number.isNaN(effectiveVendorId)) {
      return res.status(400).json({ success: false, message: 'Invalid vendor ID.' });
    }

    const where = {};
    if (req.query.status && req.query.status !== 'all') {
      where.status = req.query.status;
    }

    const reviews = await ProductReview.findAll({
      where,
      include: [
        {
          model: Product,
          as: 'product',
          where: { sellerId: effectiveVendorId },
          attributes: ['id', 'name', 'sellerId']
        },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'username', 'email']
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json({ success: true, data: reviews.map((review) => serializeReview(review)) });
  } catch (error) {
    console.error('Get Product Vendor Reviews Error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch reviews.' });
  }
};

exports.getAllReviews = async (req, res) => {
  try {
    const { status } = req.query;
    const where = {};
    if (status && status !== 'all') where.status = status;

    const reviews = await ProductReview.findAll({
      where,
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'username', 'email', 'profileImage'] },
        { model: Product, as: 'product', attributes: ['id', 'name', 'sellerId', 'coverImage'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json({ success: true, data: reviews.map((review) => serializeReview(review)) });
  } catch (error) {
    console.error('Get Product All Reviews Error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch reviews.' });
  }
};

exports.updateReviewStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    const review = await ProductReview.findByPk(id);
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found.' });
    }

    review.status = status;
    await review.save();
    await recalculateProductRating(review.productId);

    res.json({ success: true, message: `Review ${status} successfully.` });
  } catch (error) {
    console.error('Update Product Review Status Error:', error);
    res.status(500).json({ success: false, message: 'Failed to update review status.' });
  }
};

exports.deleteReview = async (req, res) => {
  try {
    const { id } = req.params;
    const review = await ProductReview.findByPk(id);
    if (!review) return res.status(404).json({ success: false, message: 'Review not found' });

    const productId = review.productId;
    await review.destroy();
    await recalculateProductRating(productId);

    res.json({ success: true, message: 'Review deleted' });
  } catch (error) {
    console.error('Delete Product Review Error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete review' });
  }
};
