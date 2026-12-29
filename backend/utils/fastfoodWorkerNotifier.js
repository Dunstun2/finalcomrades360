const { FastFoodWorker, User } = require('../database/models.registry');
const { createNotification } = require('./notificationHelpers');
const { sendMessage } = require('./messageService');
const { sendEmail } = require('./mailer');

/**
 * Notify fastfood workers and seller when a new order is placed
 * @param {Object} order - The order object
 * @param {Array} orderItems - Array of order items (enriched with FastFood association)
 */
async function notifyFastFoodWorkersOnNewOrder(order, orderItems) {
    try {
        // Filter fastfood items from order
        const fastFoodItems = orderItems.filter(item => item.fastFoodId);

        console.log(`[WorkerNotify] Order #${order.orderNumber}: ${orderItems.length} total items, ${fastFoodItems.length} fastfood items`);

        if (fastFoodItems.length === 0) {
            console.log(`[WorkerNotify] No fastfood items found in order #${order.orderNumber} — skipping worker notification`);
            return;
        }

        const notificationPromises = [];

        // Group items by fastfood for cleaner notifications
        const itemsByFastFood = {};
        fastFoodItems.forEach(item => {
            if (!itemsByFastFood[item.fastFoodId]) {
                itemsByFastFood[item.fastFoodId] = [];
            }
            itemsByFastFood[item.fastFoodId].push(item);
        });

        // Notify workers for each fastfood item
        for (const [fastFoodId, items] of Object.entries(itemsByFastFood)) {
            // Get workers assigned to this fastfood
            const workers = await FastFoodWorker.findAll({
                where: {
                    fastFoodId: parseInt(fastFoodId),
                    isActive: true
                },
                include: [
                    {
                        model: User,
                        as: 'user',
                        attributes: ['id', 'name', 'phone', 'email']
                    }
                ]
            });

            // Get fastfood details — alias can be 'FastFood' (Sequelize include) or 'fastFood'
            const fastFoodItem = items[0].FastFood || items[0].fastFood;
            const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

            console.log(`[WorkerNotify] FastFood #${fastFoodId} (${fastFoodItem?.name || 'Unknown'}): found ${workers.length} active worker(s)`);

            // Notify each worker
            for (const worker of workers) {
                console.log(`[WorkerNotify] Notifying worker: ${worker.name} | phone=${worker.phone} | email=${worker.email} | channels=${JSON.stringify(worker.notificationChannels)}`);
                // In-app notification
                notificationPromises.push(
                    createNotification(
                        worker.userId,
                        `New Order Alert! 🔔`,
                        `New order #${order.orderNumber} - ${itemCount}x ${fastFoodItem?.name || 'item'}. Please review and accept.`,
                        'order'
                    )
                );

                // Multi-channel notification based on worker's channel preferences
                if (worker.notificationChannels) {
                    const channels = worker.notificationChannels;
                    const alertMessage = `🔔 New Order Alert!\nOrder #${order.orderNumber} - ${itemCount}x ${fastFoodItem?.name || 'item'}\nTotal: KES ${order.total}\n\nPlease login to accept and prepare.`;
                    const workerPhone = worker.phone && !worker.phone.startsWith('nophone_') ? worker.phone : null;
                    const workerEmail = worker.email && !worker.email.startsWith('noemail_') ? worker.email : null;

                    // WhatsApp / SMS
                    if ((channels.whatsapp || channels.sms) && workerPhone) {
                        notificationPromises.push(
                            sendMessage(workerPhone, alertMessage, channels.whatsapp ? 'whatsapp' : 'sms')
                                .catch(e => console.warn(`[WorkerNotify] Phone alert failed for worker ${worker.id}:`, e.message))
                        );
                    }

                    // Email
                    if (channels.email && workerEmail) {
                        notificationPromises.push(
                            sendEmail(
                                workerEmail,
                                `New FastFood Order #${order.orderNumber}`,
                                alertMessage
                            ).catch(e => console.warn(`[WorkerNotify] Email alert failed for worker ${worker.id}:`, e.message))
                        );
                    }
                }
            }

            // Also notify the seller (kitchen owner) using FastFood.vendor
            const sellerIdToNotify = fastFoodItem?.vendor || fastFoodItem?.sellerId || null;
            if (sellerIdToNotify) {
                notificationPromises.push(
                    createNotification(
                        sellerIdToNotify,
                        `New Order - ${fastFoodItem?.name || 'FastFood'} 📦`,
                        `Order #${order.orderNumber} - ${itemCount}x ${fastFoodItem?.name || 'item'}. Your team has been notified.`,
                        'order'
                    )
                );
            }
        }

        // Execute all notifications
        await Promise.allSettled(notificationPromises);

        console.log(`✅ Notified workers for order #${order.orderNumber}`);

    } catch (error) {
        console.error('Error notifying fastfood workers:', error);
        // Don't throw - notification failure shouldn't break order processing
    }
}

/**
 * Notify seller and customer when worker accepts order
 * @param {Object} orderItem - The order item
 * @param {Object} worker - The worker who accepted
 */
async function notifyOrderAccepted(orderItem, worker) {
    try {
        const notificationPromises = [];
        const order = orderItem.order || orderItem.Order || {};
        const fastFood = orderItem.fastFood || orderItem.FastFood || {};

        // Notify seller
        notificationPromises.push(
            createNotification(
                worker.sellerId,
                'Order Accepted 🎯',
                `${worker.name} accepted order #${order.orderNumber} for ${fastFood.name}`,
                'info'
            )
        );

        // Notify customer (in-app only — safe, no broken cross-channel call)
        if (order.userId) {
            notificationPromises.push(
                createNotification(
                    order.userId,
                    'Order Accepted! 🎉',
                    `Your order for ${fastFood.name} has been accepted and is being prepared.`,
                    'order'
                )
            );
        }

        await Promise.allSettled(notificationPromises);

    } catch (error) {
        console.error('Error notifying order acceptance:', error);
    }
}

/**
 * Notify seller and customer when order is packed
 * @param {Object} orderItem - The order item
 * @param {Object} worker - The worker who packed
 */
async function notifyOrderPacked(orderItem, worker) {
    try {
        const notificationPromises = [];
        const order = orderItem.order || orderItem.Order || {};
        const fastFood = orderItem.fastFood || orderItem.FastFood || {};

        // Notify seller
        notificationPromises.push(
            createNotification(
                worker.sellerId,
                'Order Packed ✅',
                `${worker.name} packed order #${order.orderNumber} for ${fastFood.name}`,
                'info'
            )
        );

        // Notify customer (in-app only — safe)
        if (order.userId) {
            notificationPromises.push(
                createNotification(
                    order.userId,
                    'Order Ready! 📦',
                    `Your ${fastFood.name} is packed and ready for delivery.`,
                    'order'
                )
            );
        }

        await Promise.allSettled(notificationPromises);

    } catch (error) {
        console.error('Error notifying order packed:', error);
    }
}

const VENDOR_FASTFOOD_FEES_CONFIG_KEY = 'vendor_fastfood_fees';
const FASTFOOD_DELIVERY_INCREMENT_RATE = 0.55;

const DEFAULT_FASTFOOD_SCHEDULE = [
    { day: 'Monday', available: true, from: '08:00', to: '22:00' },
    { day: 'Tuesday', available: true, from: '08:00', to: '22:00' },
    { day: 'Wednesday', available: true, from: '08:00', to: '22:00' },
    { day: 'Thursday', available: true, from: '08:00', to: '22:00' },
    { day: 'Friday', available: true, from: '08:00', to: '22:00' },
    { day: 'Saturday', available: true, from: '08:00', to: '22:00' },
    { day: 'Sunday', available: true, from: '08:00', to: '22:00' },
    { day: 'All Days', available: true, from: '08:00', to: '22:00' }
];

const normalizeOptionalFee = (rawValue) => {
    if (rawValue === undefined || rawValue === null || rawValue === '') return null;
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return Number(parsed.toFixed(2));
};

const normalizeDeliveryTimeMinutes = (rawValue) => {
    if (rawValue === undefined || rawValue === null || rawValue === '') return null;
    const parsed = parseInt(rawValue, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return null;
    return parsed;
};

const normalizeZonesList = (rawValue) => {
    if (rawValue === undefined) return undefined;
    if (rawValue === null || rawValue === '') return [];
    let list = rawValue;
    if (typeof rawValue === 'string') {
        try {
            const parsed = JSON.parse(rawValue);
            list = Array.isArray(parsed) ? parsed : rawValue.split(/[,\n]/);
        } catch (_) {
            list = rawValue.split(/[,\n]/);
        }
    }
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
        const clean = String(item || '').trim();
        if (!clean || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        out.push(clean);
    }
    return out;
};

const normalizeAvailabilityMode = (rawValue) => {
    if (rawValue === undefined || rawValue === null || rawValue === '') return undefined;
    const upper = String(rawValue).toUpperCase().trim();
    if (['AUTO', 'OPEN', 'CLOSED'].includes(upper)) return upper;
    return undefined;
};

const normalizeAvailabilityDays = (rawValue) => {
    if (rawValue === undefined) return undefined;
    if (!rawValue) return DEFAULT_FASTFOOD_SCHEDULE.map((d) => ({ ...d }));
    let list = rawValue;
    if (typeof rawValue === 'string') {
        try {
            list = JSON.parse(rawValue);
        } catch (_) {
            return undefined;
        }
    }
    if (!Array.isArray(list) || list.length === 0) return undefined;
    const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'All Days'];
    const byDay = new Map();
    for (const entry of list) {
        if (!entry || !entry.day) continue;
        byDay.set(String(entry.day), {
            day: String(entry.day),
            available: entry.available !== false,
            from: String(entry.from || '08:00').slice(0, 5),
            to: String(entry.to || '22:00').slice(0, 5)
        });
    }
    return validDays.map((day) => byDay.get(day) || { day, available: true, from: '08:00', to: '22:00' });
};

const parseVendorFastFoodFeesMap = (rawValue) => {
    if (!rawValue) return {};
    if (typeof rawValue === 'object') return rawValue;
    if (typeof rawValue === 'string') {
        try {
            const parsed = JSON.parse(rawValue);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_) {
            return {};
        }
    }
    return {};
};

async function getVendorFastFoodFeesMap(transaction = null) {
    try {
        const { PlatformConfig } = require('../database/models.registry');
        const cfg = await PlatformConfig.findOne({
            where: { key: VENDOR_FASTFOOD_FEES_CONFIG_KEY },
            ...(transaction ? { transaction } : {})
        });
        return parseVendorFastFoodFeesMap(cfg?.value);
    } catch (_) {
        return {};
    }
}

async function saveVendorFastFoodFeesEntry(vendorId, payload = {}, transaction = null) {
    const {
        prepareOnOrderDeliveryFee,
        readyToOrderDeliveryFee,
        deliveryTimeEstimateMinutes,
        pickupAvailable,
        pickupLocation,
        deliveryCoverageZones,
        availabilityMode,
        availabilityDays
    } = payload || {};
    const { PlatformConfig } = require('../database/models.registry');
    const key = String(vendorId);
    const existingCfg = await PlatformConfig.findOne({
        where: { key: VENDOR_FASTFOOD_FEES_CONFIG_KEY },
        ...(transaction ? { transaction } : {})
    });
    const map = parseVendorFastFoodFeesMap(existingCfg?.value);
    const current = map[key] || {};

    const normalizedZones = deliveryCoverageZones !== undefined
        ? normalizeZonesList(deliveryCoverageZones)
        : normalizeZonesList(current.deliveryCoverageZones);
    const normalizedMode = availabilityMode !== undefined
        ? (normalizeAvailabilityMode(availabilityMode) || current.availabilityMode || 'AUTO')
        : (current.availabilityMode || 'AUTO');
    const normalizedDays = availabilityDays !== undefined
        ? (normalizeAvailabilityDays(availabilityDays) || DEFAULT_FASTFOOD_SCHEDULE.map((d) => ({ ...d })))
        : (Array.isArray(current.availabilityDays) && current.availabilityDays.length > 0 ? current.availabilityDays : DEFAULT_FASTFOOD_SCHEDULE.map((d) => ({ ...d })));
    const normalizedMinutes = deliveryTimeEstimateMinutes !== undefined
        ? (normalizeDeliveryTimeMinutes(deliveryTimeEstimateMinutes) ?? 30)
        : (normalizeDeliveryTimeMinutes(current.deliveryTimeEstimateMinutes) ?? 30);
    const normalizedPickup = pickupAvailable !== undefined
        ? Boolean(pickupAvailable)
        : Boolean(current.pickupAvailable);
    const normalizedPickupLocation = pickupLocation !== undefined
        ? (pickupLocation ? String(pickupLocation).trim() : null)
        : (current.pickupLocation || null);

    const nextEntry = {
        prepareOnOrderDeliveryFee: prepareOnOrderDeliveryFee !== undefined ? normalizeOptionalFee(prepareOnOrderDeliveryFee) : normalizeOptionalFee(current.prepareOnOrderDeliveryFee),
        readyToOrderDeliveryFee: readyToOrderDeliveryFee !== undefined ? normalizeOptionalFee(readyToOrderDeliveryFee) : normalizeOptionalFee(current.readyToOrderDeliveryFee),
        deliveryTimeEstimateMinutes: normalizedMinutes,
        pickupAvailable: normalizedPickup,
        pickupLocation: normalizedPickup ? normalizedPickupLocation : null,
        deliveryCoverageZones: normalizedZones || [],
        availabilityMode: normalizedMode,
        availabilityDays: normalizedDays,
        updatedAt: new Date().toISOString()
    };
    map[key] = nextEntry;
    const serialized = JSON.stringify(map);
    if (existingCfg) {
        await existingCfg.update({ value: serialized }, transaction ? { transaction } : {});
    } else {
        await PlatformConfig.create({
            key: VENDOR_FASTFOOD_FEES_CONFIG_KEY,
            value: serialized,
            description: 'Per-seller fast food delivery fees & store settings'
        }, transaction ? { transaction } : {});
    }
    return nextEntry;
}

async function getSystemFastFoodRouteFee(transaction = null) {
    try {
        const { PlatformConfig } = require('../database/models.registry');
        const routeFeesConfig = await PlatformConfig.findOne({
            where: { key: 'delivery_route_fees' },
            ...(transaction ? { transaction } : {})
        });
        if (!routeFeesConfig) return null;
        const routeFees = typeof routeFeesConfig.value === 'string'
            ? JSON.parse(routeFeesConfig.value)
            : routeFeesConfig.value;
        return normalizeOptionalFee(routeFees?.seller_to_customer?.fee);
    } catch (_) {
        return null;
    }
}

function applyVendorFastFoodFeesToItem(plainItem, vendorFeesMap = {}) {
    if (!plainItem || typeof plainItem !== 'object') return plainItem;
    const vendorId = String(plainItem.vendor || plainItem.vendorDetail?.id || '');
    const entry = vendorId ? vendorFeesMap?.[vendorId] : null;
    const mtoFee = normalizeOptionalFee(plainItem.prepareOnOrderDeliveryFee) ?? normalizeOptionalFee(entry?.prepareOnOrderDeliveryFee);
    const rtoFee = normalizeOptionalFee(plainItem.readyToOrderDeliveryFee) ?? normalizeOptionalFee(entry?.readyToOrderDeliveryFee);

    if (mtoFee !== null && plainItem.prepareOnOrderDeliveryFee == null) {
        plainItem.prepareOnOrderDeliveryFee = mtoFee;
    }
    if (rtoFee !== null && plainItem.readyToOrderDeliveryFee == null) {
        plainItem.readyToOrderDeliveryFee = rtoFee;
    }
    if (plainItem.vendorDetail && typeof plainItem.vendorDetail === 'object') {
        if (mtoFee !== null && plainItem.vendorDetail.prepareOnOrderDeliveryFee == null) {
            plainItem.vendorDetail.prepareOnOrderDeliveryFee = mtoFee;
        }
        if (rtoFee !== null && plainItem.vendorDetail.readyToOrderDeliveryFee == null) {
            plainItem.vendorDetail.readyToOrderDeliveryFee = rtoFee;
        }
    }
    if (entry) {
        if ((plainItem.deliveryTimeEstimateMinutes == null || Number(plainItem.deliveryTimeEstimateMinutes) <= 0) && entry.deliveryTimeEstimateMinutes) {
            plainItem.deliveryTimeEstimateMinutes = entry.deliveryTimeEstimateMinutes;
        }
        if (plainItem.pickupAvailable === undefined && entry.pickupAvailable !== undefined) {
            plainItem.pickupAvailable = Boolean(entry.pickupAvailable);
        }
        if (!plainItem.pickupLocation && entry.pickupLocation) {
            plainItem.pickupLocation = entry.pickupLocation;
        }
        if ((!Array.isArray(plainItem.deliveryCoverageZones) || plainItem.deliveryCoverageZones.length === 0) && Array.isArray(entry.deliveryCoverageZones) && entry.deliveryCoverageZones.length > 0) {
            plainItem.deliveryCoverageZones = entry.deliveryCoverageZones;
        }
        if ((!Array.isArray(plainItem.deliveryAreaLimits) || plainItem.deliveryAreaLimits.length === 0) && Array.isArray(entry.deliveryCoverageZones) && entry.deliveryCoverageZones.length > 0) {
            plainItem.deliveryAreaLimits = entry.deliveryCoverageZones;
        }
        if (!plainItem.availabilityMode && entry.availabilityMode) {
            plainItem.availabilityMode = entry.availabilityMode;
        }
        if ((!Array.isArray(plainItem.availabilityDays) || plainItem.availabilityDays.length === 0) && Array.isArray(entry.availabilityDays) && entry.availabilityDays.length > 0) {
            plainItem.availabilityDays = entry.availabilityDays;
        }
    }
    return plainItem;
}

function resolveEffectiveFastFoodPrepMode(fastFood, cartItem = null) {
    const prepType = String(fastFood?.preparationType || '').toLowerCase().trim();
    const rawChoice = typeof cartItem === 'string' ? cartItem : cartItem?.preparationChoice;
    const customerChoice = String(rawChoice || '').toLowerCase().trim();

    const isReadyChoice = ['ready', 'ready_to_order', 'ready_food'].includes(customerChoice);
    const isMadeToOrderChoice = ['made_to_order', 'prepare_on_order', 'prepared_on_order'].includes(customerChoice);

    const isReadyOnly = ['ready', 'ready_to_order', 'ready_food'].includes(prepType);
    const isBothMode = ['both', 'flexible'].includes(prepType) || (!isReadyOnly && Number(fastFood?.readyQuantity || 0) > 0);

    if (isBothMode) {
        if (isReadyChoice) return 'ready';
        if (isMadeToOrderChoice) return 'made_to_order';
        return Number(fastFood?.readyQuantity || 0) > 0 ? 'ready' : 'made_to_order';
    }

    if (isReadyOnly) return 'ready';
    return 'made_to_order';
}

/**
 * Resolve the initial delivery fee for a fastfood item based on seller/item
 * preparation-mode fees (`readyToOrderDeliveryFee` vs `prepareOnOrderDeliveryFee`)
 * and customer `preparationChoice`. Blank (null) falls back to system default; 0 means Free.
 *
 * @param {Object} fastFood - FastFood item
 * @param {Object} platformConfig - Platform delivery config
 * @param {Object|String} cartItem - Cart item with customer preferences or preparationChoice string (optional)
 * @returns {Number} Initial delivery fee amount before incremental scaling
 */
function calculateFastFoodDeliveryFee(fastFood, platformConfig = {}, cartItem = null) {
    if (!fastFood) return 0;

    let systemFee = null;
    if (platformConfig.delivery_route_fees?.seller_to_customer?.fee !== undefined) {
        systemFee = normalizeOptionalFee(platformConfig.delivery_route_fees.seller_to_customer.fee);
    } else if (platformConfig.seller_to_customer_fee !== undefined) {
        systemFee = normalizeOptionalFee(platformConfig.seller_to_customer_fee);
    } else if (platformConfig.systemDeliveryFee !== undefined) {
        systemFee = normalizeOptionalFee(platformConfig.systemDeliveryFee);
    } else if (platformConfig.defaultDeliveryFee !== undefined) {
        systemFee = normalizeOptionalFee(platformConfig.defaultDeliveryFee);
    }

    const vendorId = String(fastFood.vendor || fastFood.vendorDetail?.id || '');
    const vendorEntry = platformConfig.vendorFeeEntry || (vendorId && platformConfig.vendorFees ? platformConfig.vendorFees[vendorId] : null) || null;

    const readyFee =
        normalizeOptionalFee(fastFood.readyToOrderDeliveryFee) ??
        normalizeOptionalFee(vendorEntry?.readyToOrderDeliveryFee) ??
        normalizeOptionalFee(fastFood.vendorDetail?.readyToOrderDeliveryFee);

    const madeToOrderFee =
        normalizeOptionalFee(fastFood.prepareOnOrderDeliveryFee) ??
        normalizeOptionalFee(vendorEntry?.prepareOnOrderDeliveryFee) ??
        normalizeOptionalFee(fastFood.vendorDetail?.prepareOnOrderDeliveryFee);

    const legacyFallbackFee =
        normalizeOptionalFee(fastFood.vendorDetail?.fastFoodDeliveryFee) ??
        normalizeOptionalFee(fastFood.deliveryFee);

    const effectiveMode = resolveEffectiveFastFoodPrepMode(fastFood, cartItem);

    if (effectiveMode === 'ready') {
        if (readyFee !== null) return readyFee;
        if (systemFee !== null) return systemFee;
        if (legacyFallbackFee !== null) return legacyFallbackFee;
        return 0;
    }

    if (madeToOrderFee !== null) return madeToOrderFee;
    if (systemFee !== null) return systemFee;
    if (legacyFallbackFee !== null) return legacyFallbackFee;
    return 0;
}

function calculateFastFoodSellerIncrementalFee(baseFee, itemCount) {
    const safeBaseFee = Number(baseFee || 0);
    const safeItemCount = Number(itemCount || 0);
    if (safeBaseFee <= 0 || safeItemCount <= 0) return 0;
    const extraItems = Math.max(0, safeItemCount - 1);
    return safeBaseFee + (safeBaseFee * FASTFOOD_DELIVERY_INCREMENT_RATE * extraItems);
}

module.exports = {
    notifyFastFoodWorkersOnNewOrder,
    notifyOrderAccepted,
    notifyOrderPacked,
    VENDOR_FASTFOOD_FEES_CONFIG_KEY,
    FASTFOOD_DELIVERY_INCREMENT_RATE,
    DEFAULT_FASTFOOD_SCHEDULE,
    normalizeOptionalFee,
    normalizeDeliveryTimeMinutes,
    normalizeZonesList,
    normalizeAvailabilityMode,
    normalizeAvailabilityDays,
    getVendorFastFoodFeesMap,
    saveVendorFastFoodFeesEntry,
    getSystemFastFoodRouteFee,
    applyVendorFastFoodFeesToItem,
    resolveEffectiveFastFoodPrepMode,
    calculateFastFoodDeliveryFee,
    calculateFastFoodSellerIncrementalFee
};
