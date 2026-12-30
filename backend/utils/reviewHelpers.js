const { Op } = require('sequelize');
const {
  Order,
  OrderItem,
  User,
  Product,
  ProductReview,
  FastFood,
  FastFoodReview
} = require('../database/models.registry');

const DELIVERED_STATUSES = ['delivered', 'completed'];

const extractPhoneLast9 = (raw) => {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str || str.startsWith('nophone_') || str.startsWith('placeholder-') || str === 'System') {
    return null;
  }
  const digits = str.replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : null;
};

const normalizeRealEmail = (raw) => {
  if (!raw) return null;
  const str = String(raw).trim().toLowerCase();
  if (!str || str.startsWith('noemail_') || str.startsWith('placeholder-') || !str.includes('@')) {
    return null;
  }
  return str;
};

/**
 * Verifies that the authenticated user has a delivered/completed order
 * containing the specified product or fastfood item.
 */
async function hasDeliveredOrderForItem({ userId, itemType, itemId, orderId = null }) {
  const numericItemId = Number(itemId);
  if (!userId || !Number.isFinite(numericItemId) || numericItemId <= 0) {
    return false;
  }

  const dbUser = await User.findByPk(userId, {
    attributes: ['id', 'phone', 'businessPhone', 'email']
  });
  if (!dbUser) return false;

  const phoneLast9Set = new Set(
    [extractPhoneLast9(dbUser.phone), extractPhoneLast9(dbUser.businessPhone)].filter(Boolean)
  );
  const userEmail = normalizeRealEmail(dbUser.email);

  const guestOwnershipMatchers = [];
  for (const p9 of phoneLast9Set) {
    guestOwnershipMatchers.push({ customerPhone: { [Op.like]: `%${p9}` } });
  }
  if (userEmail) {
    guestOwnershipMatchers.push({ customerEmail: userEmail });
  }

  const ownershipOr = [{ userId: dbUser.id }];
  if (guestOwnershipMatchers.length > 0) {
    ownershipOr.push({
      userId: null,
      [Op.or]: guestOwnershipMatchers
    });
  }

  const orderWhere = {
    status: { [Op.in]: DELIVERED_STATUSES },
    [Op.or]: ownershipOr
  };

  if (orderId && Number.isFinite(Number(orderId))) {
    orderWhere.id = Number(orderId);
  }

  const itemWhere = itemType === 'fastfood'
    ? { fastFoodId: numericItemId }
    : { productId: numericItemId };

  const matchedItem = await OrderItem.findOne({
    where: itemWhere,
    include: [
      {
        model: Order,
        required: true,
        where: orderWhere,
        attributes: ['id', 'status', 'userId']
      }
    ]
  });

  if (matchedItem) return true;

  // Fallback for grouped checkout views where parent orderId differs from sub-order OrderItem.orderId
  if (orderId && Number.isFinite(Number(orderId))) {
    const anyDeliveredMatch = await OrderItem.findOne({
      where: itemWhere,
      include: [
        {
          model: Order,
          required: true,
          where: {
            status: { [Op.in]: DELIVERED_STATUSES },
            [Op.or]: ownershipOr
          },
          attributes: ['id', 'status', 'userId']
        }
      ]
    });
    return Boolean(anyDeliveredMatch);
  }

  return false;
}

/**
 * Recalculates Product.rating and Product.reviewCount from approved ProductReview rows.
 */
async function recalculateProductRating(productId) {
  const numericId = Number(productId);
  if (!Number.isFinite(numericId) || numericId <= 0) return null;

  const approved = await ProductReview.findAll({
    where: { productId: numericId, status: 'approved' },
    attributes: ['rating']
  });

  const count = approved.length;
  const average = count > 0
    ? Number((approved.reduce((sum, r) => sum + Number(r.rating || 0), 0) / count).toFixed(2))
    : 0;

  await Product.update(
    { rating: average, reviewCount: count },
    { where: { id: numericId } }
  );

  return { average, count };
}

/**
 * Recalculates FastFood.ratings ({ average, count }) from approved FastFoodReview rows.
 */
async function recalculateFastFoodRating(fastFoodId) {
  const numericId = Number(fastFoodId);
  if (!Number.isFinite(numericId) || numericId <= 0) return null;

  const approved = await FastFoodReview.findAll({
    where: { fastFoodId: numericId, status: 'approved' },
    attributes: ['rating']
  });

  const count = approved.length;
  const average = count > 0
    ? Number((approved.reduce((sum, r) => sum + Number(r.rating || 0), 0) / count).toFixed(2))
    : 0;

  await FastFood.update(
    { ratings: { average, count } },
    { where: { id: numericId } }
  );

  return { average, count };
}

module.exports = {
  hasDeliveredOrderForItem,
  recalculateProductRating,
  recalculateFastFoodRating
};
