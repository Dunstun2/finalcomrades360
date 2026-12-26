const loyaltyService = require('../services/LoyaltyPointsService');

/**
 * Award loyalty points when an order reaches delivered/completed status
 * This should be called in the order status update flow
 */
async function awardPointsOnOrderDelivery(order, transaction = null) {
  try {
    // Only award points for completed or delivered orders with valid userId
    if (!order.userId || !['delivered', 'completed'].includes(order.status)) {
      return { success: false, reason: 'Order not eligible for points' };
    }

    // Check if points were already awarded (prevent double-awarding)
    const existingLedger = await require('../../../database/models.registry').LoyaltyPointsLedger.findOne({
      where: {
        userId: order.userId,
        orderId: order.id,
        transactionType: 'order_purchase'
      }
    });

    if (existingLedger) {
      return { success: false, reason: 'Points already awarded for this order' };
    }

    // Award points
    const result = await loyaltyService.awardOrderPoints({
      userId: order.userId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderTotal: Number(order.total),
      transaction
    });

    return result;
  } catch (err) {
    console.error('[orderIntegration.awardPointsOnOrderDelivery] Error:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Refund loyalty points when an order is cancelled
 * This should be called in the order cancellation flow
 */
async function refundPointsOnOrderCancellation(order, transaction = null) {
  try {
    if (!order.userId || !order.id) {
      return { success: false, reason: 'Invalid order' };
    }

    const result = await loyaltyService.refundOrderPoints({
      userId: order.userId,
      orderId: order.id,
      transaction
    });

    return result;
  } catch (err) {
    console.error('[orderIntegration.refundPointsOnOrderCancellation] Error:', err);
    return { success: false, error: err.message };
  }
}

module.exports = {
  awardPointsOnOrderDelivery,
  refundPointsOnOrderCancellation
};
