const { Order, OrderItem, Product, FastFood, User, Warehouse, PickupStation, FastFoodPickupPoint } = require('../database/models.registry');
const { Op } = require('sequelize');

const PRODUCT_ROUTING_STRATEGIES = ['warehouse', 'pick_station', 'direct_delivery'];
const FASTFOOD_ROUTING_STRATEGIES = ['direct_delivery', 'fastfood_pickup_point'];

/**
 * Analyze order composition to determine seller count and delivery eligibility
 * @param {number} orderId - Order ID
 * @returns {Promise<Object>} Analysis result
 */
async function analyzeOrderComposition(orderId) {
  const order = await Order.findByPk(orderId);

  if (!order) {
    throw new Error('Order not found');
  }

  const orderItems = await OrderItem.findAll({
    where: { orderId }
  });

  order.OrderItems = orderItems || [];

  // Collect unique seller IDs from order items
  const sellerIds = new Set();
  
  order.OrderItems.forEach(item => {
    const sellerId = item.sellerId || item.Product?.sellerId || item.FastFood?.vendor;
    if (sellerId) {
      sellerIds.add(sellerId);
    }
  });

  const uniqueSellerIds = Array.from(sellerIds);
  const isSingleSeller = uniqueSellerIds.length === 1;
  const isMultiSeller = uniqueSellerIds.length > 1;
  const hasFastFoodItems = (order.OrderItems || []).some(item => !!item.fastFoodId);
  const hasNonFastFoodItems = (order.OrderItems || []).some(item => !!item.productId || !!item.serviceId);
  const isFastFoodOnlyOrder = hasFastFoodItems && !hasNonFastFoodItems;
  const isMixedOrder = hasFastFoodItems && hasNonFastFoodItems;
  const orderCategory = isMixedOrder ? 'mixed' : (isFastFoodOnlyOrder ? 'fastfood' : 'product');
  
  // Check if customer requested home delivery
  const isHomeDelivery = order.deliveryMethod === 'home_delivery';
  const isPickStation = order.deliveryMethod === 'pick_station';

  // Direct delivery is eligible only if:
  // - Single seller order
  // - Customer requested home delivery
  const directDeliveryEligible = !isMixedOrder && (isFastFoodOnlyOrder || (isSingleSeller && isHomeDelivery));
  const allowedRoutingStrategies = isMixedOrder
    ? []
    : (isFastFoodOnlyOrder ? FASTFOOD_ROUTING_STRATEGIES : PRODUCT_ROUTING_STRATEGIES);
  const defaultRoutingStrategy = isMixedOrder
    ? null
    : (isFastFoodOnlyOrder
      ? (isPickStation ? 'fastfood_pickup_point' : 'direct_delivery')
      : (isPickStation ? 'pick_station' : 'direct_delivery'));
  const routingBlockedReason = isMixedOrder
    ? 'This order contains both product and fastfood items. Routing must be handled after the order is separated by type.'
    : null;

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    sellerCount: uniqueSellerIds.length,
    sellerIds: uniqueSellerIds,
    isSingleSeller,
    isMultiSeller,
    isFastFoodOnlyOrder,
    isMixedOrder,
    hasFastFoodItems,
    hasNonFastFoodItems,
    orderCategory,
    deliveryMethod: order.deliveryMethod,
    isHomeDelivery,
    isPickStation,
    directDeliveryEligible,
    allowedRoutingStrategies,
    defaultRoutingStrategy,
    routingBlockedReason,
    deliveryAddress: order.deliveryAddress,
    pickStation: order.pickStation,
    pickStationId: order.pickupStationId,
    currentStatus: order.status
  };
}

/**
 * Get all seller IDs involved in an order (for notifications/authorization)
 * @param {number} orderId - Order ID
 * @returns {Promise<Array<number>>} Array of seller user IDs
 */
async function getOrderSellerIds(orderId) {
  const items = await OrderItem.findAll({
    where: { orderId },
    include: [
      { model: Product, attributes: ['sellerId'] },
      { model: FastFood, attributes: ['vendor'] }
    ]
  });

  const sellerIds = new Set();
  
  items.forEach(item => {
    const sellerId = item.sellerId || item.Product?.sellerId || item.FastFood?.vendor;
    if (sellerId) {
      sellerIds.add(sellerId);
    }
  });

  return Array.from(sellerIds);
}

/**
 * Check if a user is a seller for any item in an order
 * @param {number} orderId - Order ID
 * @param {number} userId - User ID to check
 * @returns {Promise<boolean>} True if user is a seller for this order
 */
async function isUserSellerForOrder(orderId, userId) {
  const sellerIds = await getOrderSellerIds(orderId);
  return sellerIds.includes(userId);
}

/**
 * Get destination details based on admin routing strategy
 * @param {Object} order - Order instance with routing fields
 * @returns {Promise<Object>} Destination details
 */
async function getDestinationDetails(order) {
  if (!order.adminRoutingStrategy) {
    return null;
  }

  let destination = null;
  
  if (order.adminRoutingStrategy === 'warehouse' && order.destinationWarehouseId) {
    destination = await Warehouse.findByPk(order.destinationWarehouseId);
    return {
      type: 'warehouse',
      id: destination?.id,
      name: destination?.name,
      address: destination?.address,
      contactPhone: destination?.contactPhone,
      landmark: destination?.landmark
    };
  }

  if (order.adminRoutingStrategy === 'pick_station' && order.destinationPickStationId) {
    destination = await PickupStation.findByPk(order.destinationPickStationId);
    return {
      type: 'pick_station',
      id: destination?.id,
      name: destination?.name,
      address: destination?.location,
      contactPhone: destination?.contactPhone
    };
  }

  if (order.adminRoutingStrategy === 'fastfood_pickup_point' && order.destinationFastFoodPickupPointId) {
    destination = await FastFoodPickupPoint.findByPk(order.destinationFastFoodPickupPointId);
    return {
      type: 'fastfood_pickup_point',
      id: destination?.id,
      name: destination?.name,
      address: destination?.address,
      contactPhone: destination?.contactPhone
    };
  }

  if (order.adminRoutingStrategy === 'direct_delivery') {
    return {
      type: 'direct_delivery',
      address: order.deliveryAddress,
      customerName: order.customerName,
      customerPhone: order.customerPhone
    };
  }

  return null;
}

/**
 * Validate admin routing selection
 * @param {string} strategy - Routing strategy
 * @param {Object} order - Order instance
 * @param {number|null} warehouseId - Warehouse ID (if strategy is warehouse)
 * @param {number|null} pickStationId - Pick station ID (if strategy is pick_station)
 * @param {number|null} fastFoodPickupPointId - Fastfood pickup point ID (if strategy is fastfood_pickup_point)
 * @returns {Promise<Object>} Validation result
 */
async function validateRoutingSelection(strategy, order, warehouseId = null, pickStationId = null, fastFoodPickupPointId = null) {
  const errors = [];

  // Analyze order composition
  const analysis = await analyzeOrderComposition(order.id);

  if (analysis.isMixedOrder) {
    errors.push(analysis.routingBlockedReason || 'Mixed product and fastfood orders are not supported for routing.');
  }

  if (!analysis.allowedRoutingStrategies.includes(strategy)) {
    errors.push(`Routing strategy "${strategy}" is not allowed for this order type.`);
  }

  // Validate direct delivery eligibility
  if (strategy === 'direct_delivery') {
    if (!analysis.directDeliveryEligible) {
      if (!analysis.isSingleSeller) {
        errors.push('Direct delivery is only available for single-seller orders');
      }
      if (!analysis.isHomeDelivery) {
        errors.push('Direct delivery is only available for home delivery orders');
      }
    }
  }

  // Validate warehouse selection
  if (strategy === 'warehouse') {
    if (!warehouseId) {
      errors.push('Warehouse must be selected for warehouse routing');
    } else {
      const warehouse = await Warehouse.findByPk(warehouseId);
      if (!warehouse || !warehouse.isActive) {
        errors.push('Selected warehouse is not available');
      }
    }
  }

  // Validate pick station selection
  if (strategy === 'pick_station') {
    if (!pickStationId) {
      errors.push('Pick station must be selected for pick station routing');
    } else {
      const station = await PickupStation.findByPk(pickStationId);
      if (!station || !station.isActive) {
        errors.push('Selected pick station is not available');
      }
    }
  }

  if (strategy === 'fastfood_pickup_point') {
    if (!analysis.isFastFoodOnlyOrder) {
      errors.push('Fastfood pickup point is only available for fastfood-only orders.');
    }

    if (!fastFoodPickupPointId) {
      errors.push('Fastfood pickup point must be selected for this routing strategy.');
    } else {
      const point = await FastFoodPickupPoint.findByPk(fastFoodPickupPointId);
      if (!point || point.isActive === false) {
        errors.push('Selected fastfood pickup point is not available.');
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    analysis
  };
}

/**
 * Standard includes for order socket updates to ensure UI has routing details
 */
const ORDER_SOCKET_INCLUDES = [
  { model: Warehouse, as: 'DestinationWarehouse' },
  { model: PickupStation, as: 'DestinationPickStation' },
  { model: FastFoodPickupPoint, as: 'DestinationFastFoodPickupPoint' },
  { model: User, as: 'seller', attributes: ['id', 'name', 'businessName', 'businessAddress'] },
  { model: User, as: 'deliveryAgent', attributes: ['id', 'name', 'phone'] }
];

/**
 * Format order data for socket emissions (fat payload)
 * Includes routing destinations for UI sync
 */
function formatOrderSocketData(order) {
  if (!order) return null;
  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    adminRoutingStrategy: order.adminRoutingStrategy,
    destinationWarehouseId: order.destinationWarehouseId,
    destinationPickStationId: order.destinationPickStationId,
    destinationFastFoodPickupPointId: order.destinationFastFoodPickupPointId,
    DestinationWarehouse: order.DestinationWarehouse,
    DestinationPickStation: order.DestinationPickStation,
    DestinationFastFoodPickupPoint: order.DestinationFastFoodPickupPoint,
    shippingType: order.shippingType,
    updatedAt: order.updatedAt,
    paymentConfirmed: order.paymentConfirmed,
    sellerConfirmed: order.sellerConfirmed,
    sellerHandoverConfirmed: order.sellerHandoverConfirmed,
    adminRoutingNotes: order.adminRoutingNotes,
    deliveryMethod: order.deliveryMethod,
    destinationSet: true // Hint for UI that destination is populated
  };
}

/**
 * Parse a time string ("HH:MM", "H:MM AM/PM", etc.) into { hours, minutes }.
 */
function parseTimeHHMM(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3] ? match[3].toUpperCase() : null;
  if (meridiem) {
    if (hours === 12) hours = meridiem === 'AM' ? 0 : 12;
    else if (meridiem === 'PM') hours += 12;
  }
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return { hours, minutes };
}

/**
 * Build a Date for today (Africa/Nairobi, UTC+3) at the specified HH:MM,
 * rolling to tomorrow only for genuine late-night -> early-morning rollover
 * (e.g., placed at 23:15 EAT for a 00:30 EAT batch).
 */
function buildSameDayNairobiDate(hours, minutes, now = new Date()) {
  const nairobiParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now).reduce((acc, p) => {
    if (p.type !== 'literal') acc[p.type] = p.value;
    return acc;
  }, {});

  const y = Number(nairobiParts.year);
  const m = Number(nairobiParts.month);
  const d = Number(nairobiParts.day);
  const nowHour = Number(nairobiParts.hour);

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const mmStr = String(m).padStart(2, '0');
  const ddStr = String(d).padStart(2, '0');

  let target = new Date(`${y}-${mmStr}-${ddStr}T${hh}:${mm}:00+03:00`);

  // Midnight rollover: placed late evening (>= 20:00) for an early morning time (< 06:00)
  if (nowHour >= 20 && hours < 6 && target.getTime() < now.getTime()) {
    target = new Date(target.getTime() + 24 * 60 * 60 * 1000);
  } else if (target.getTime() <= now.getTime()) {
    // Specified time just passed today — keep same-day and give a 30-min window
    target = new Date(now.getTime() + 30 * 60 * 1000);
  }

  return target;
}

/**
 * Compute estimated delivery duration in minutes from FastFood items:
 * For each fastfood item, uses preparationTimeMinutes + deliveryTimeEstimateMinutes
 * (respecting `ready` prep type where prep time defaults to 0-5 mins if omitted),
 * and takes the maximum across all fastfood items in the order.
 * Falls back to 45 minutes if no item estimate is available.
 */
function resolveFastFoodEstimateMinutes(items = []) {
  if (!Array.isArray(items) || items.length === 0) return 45;

  let maxMinutes = 0;
  for (const entry of items) {
    const type = String(entry?.type || entry?.itemType || '').toLowerCase().trim();
    const isFastFood = type === 'fastfood' || Boolean(entry?.fastFoodId) || Boolean(entry?.fastFood);
    if (!isFastFood && type && type !== '') continue;

    const modelObj = entry?.product || entry?.dbItem || entry?.fastFood || entry;
    const prepRaw = Number(modelObj?.preparationTimeMinutes);
    const delivRaw = Number(modelObj?.deliveryTimeEstimateMinutes);

    const prepMin = Number.isFinite(prepRaw) && prepRaw > 0
      ? prepRaw
      : (modelObj?.preparationType === 'ready' ? 5 : 0);
    const delivMin = Number.isFinite(delivRaw) && delivRaw > 0 ? delivRaw : 0;

    const totalForItem = prepMin + delivMin;
    if (totalForItem > maxMinutes) {
      maxMinutes = totalForItem;
    }
  }

  return maxMinutes > 0 ? maxMinutes : 45;
}

/**
 * Compute estimatedDelivery (and effective deliveryTimePreference):
 * - FastFood:
 *   1) Batch (batchId -> Batch.expectedDelivery or Batch.endTime) on same day
 *   2) Specified deliveryTimePreference on same day
 *   3) Item-level estimated delivery time (prep + deliveryTimeEstimateMinutes) from now
 * - Products / Services / Mixed: now + 3 days.
 */
async function computeEstimatedDelivery({
  isFastFoodOnly,
  batchId = null,
  deliveryTimePreference = null,
  items = [],
  now = new Date(),
  transaction = null
}) {
  if (!isFastFoodOnly) {
    const productEta = new Date(now);
    productEta.setDate(productEta.getDate() + 3);
    return { estimatedDelivery: productEta, resolvedTimePreference: deliveryTimePreference || null };
  }

  let timeStr = null;
  let resolvedTimePreference = deliveryTimePreference ? String(deliveryTimePreference).trim() : null;

  if (batchId) {
    try {
      const { Batch } = require('../database/models.registry');
      const batch = await Batch.findByPk(Number(batchId), { transaction: transaction || undefined });
      if (batch) {
        const batchTime = batch.expectedDelivery || batch.endTime || null;
        if (batchTime && parseTimeHHMM(batchTime)) {
          timeStr = batchTime;
          if (!resolvedTimePreference) {
            resolvedTimePreference = batchTime;
          }
        }
      }
    } catch (e) {
      console.warn('[computeEstimatedDelivery] Failed loading batch:', e.message);
    }
  }

  if (!timeStr && resolvedTimePreference) {
    if (parseTimeHHMM(resolvedTimePreference)) {
      timeStr = resolvedTimePreference;
    } else {
      const parsedIso = new Date(resolvedTimePreference);
      if (!isNaN(parsedIso.getTime()) && parsedIso.getTime() > now.getTime()) {
        return { estimatedDelivery: parsedIso, resolvedTimePreference };
      }
    }
  }

  if (timeStr) {
    const { hours, minutes } = parseTimeHHMM(timeStr);
    return {
      estimatedDelivery: buildSameDayNairobiDate(hours, minutes, now),
      resolvedTimePreference
    };
  }

  // Fallback when neither batch nor Preferred Delivery Time is given:
  // use FastFood items' estimated delivery time (prep + delivery estimate)
  const estimateMinutes = resolveFastFoodEstimateMinutes(items);
  return {
    estimatedDelivery: new Date(now.getTime() + estimateMinutes * 60 * 1000),
    resolvedTimePreference: null
  };
}

module.exports = {
  analyzeOrderComposition,
  getOrderSellerIds,
  isUserSellerForOrder,
  getDestinationDetails,
  validateRoutingSelection,
  ORDER_SOCKET_INCLUDES,
  formatOrderSocketData,
  computeEstimatedDelivery
};
