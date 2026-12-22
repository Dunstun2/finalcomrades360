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

/**
 * Calculate appropriate delivery fee based on preparation type
 * Rule:
 * 1. ready_to_order (or 'ready'): Use system route delivery fee (e.g. seller_to_customer from system config).
 * 2. prepare_on_order ('made_to_order'): Each fastfood has its unique delivery fee set by admin.
 * 
 * @param {Object} fastFood - FastFood item
 * @param {Object} platformConfig - Platform delivery config
 * @param {Object} cartItem - Cart item with customer preferences (optional)
 * @returns {Number} Delivery fee amount
 */
function calculateFastFoodDeliveryFee(fastFood, platformConfig = {}, cartItem = null) {
    if (!fastFood) return 0;

    // 0. Canonical Seller Profile Delivery Fee (set once per vendor by Admin)
    const vendorProfileFee = fastFood.vendorDetail?.fastFoodDeliveryFee;
    if (vendorProfileFee !== null && vendorProfileFee !== undefined) {
        const parsedVendorFee = parseFloat(vendorProfileFee);
        if (Number.isFinite(parsedVendorFee) && parsedVendorFee >= 0) {
            return parsedVendorFee;
        }
    }

    let systemFee = 0;
    if (platformConfig.delivery_route_fees?.seller_to_customer?.fee !== undefined) {
        systemFee = parseFloat(platformConfig.delivery_route_fees.seller_to_customer.fee);
    } else if (platformConfig.seller_to_customer_fee !== undefined) {
        systemFee = parseFloat(platformConfig.seller_to_customer_fee);
    } else if (platformConfig.systemDeliveryFee !== undefined) {
        systemFee = parseFloat(platformConfig.systemDeliveryFee);
    } else if (platformConfig.defaultDeliveryFee !== undefined) {
        systemFee = parseFloat(platformConfig.defaultDeliveryFee);
    }

    const prepType = String(fastFood.preparationType || '').toLowerCase();
    const isMadeToOrder = prepType === 'made_to_order' || prepType === 'prepare_on_order';
    const isReady = prepType === 'ready' || prepType === 'ready_to_order';
    const isBothMode = prepType === 'both' || (isMadeToOrder && Number(fastFood.readyQuantity || 0) > 0);

    // Check customer's section choice from cart item
    const customerChoice = cartItem?.preparationChoice;

    // SCENARIO 1: BOTH mode - Customer chose which section to order from
    if (isBothMode && customerChoice) {
        if (customerChoice === 'ready' && fastFood.readyToOrderDeliveryFee != null) {
            return parseFloat(fastFood.readyToOrderDeliveryFee);
        }
        if (customerChoice === 'made_to_order' && fastFood.prepareOnOrderDeliveryFee != null) {
            return parseFloat(fastFood.prepareOnOrderDeliveryFee);
        }
    }

    // SCENARIO 2: Ready Only - Use readyToOrderDeliveryFee
    if (isReady && !isBothMode) {
        if (fastFood.readyToOrderDeliveryFee != null) {
            return parseFloat(fastFood.readyToOrderDeliveryFee);
        }
        // Fallback to system fee for ready items
        return systemFee > 0 ? systemFee : parseFloat(fastFood.deliveryFee || 0);
    }

    // SCENARIO 3: Made to Order Only - Use prepareOnOrderDeliveryFee
    if (isMadeToOrder && !isBothMode) {
        if (fastFood.prepareOnOrderDeliveryFee != null) {
            return parseFloat(fastFood.prepareOnOrderDeliveryFee);
        }
    }

    // Fallback: item deliveryFee if defined, otherwise system fee
    if (fastFood.deliveryFee !== null && fastFood.deliveryFee !== undefined && Number(fastFood.deliveryFee) > 0) {
        return parseFloat(fastFood.deliveryFee);
    }

    return systemFee;
}

module.exports = {
    notifyFastFoodWorkersOnNewOrder,
    notifyOrderAccepted,
    notifyOrderPacked,
    calculateFastFoodDeliveryFee
};
