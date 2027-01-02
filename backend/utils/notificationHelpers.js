const fs = require('fs');
const path = require('path');
const { Notification, PlatformConfig, User, PaymentMethod, Voucher } = require('../database/models.registry');
const { sendMessage } = require('./messageService');
const { getDynamicMessage, getEnabledChannels, stripWhatsAppFormatting } = require('./templateUtils');
const { sendEmail } = require('./mailer');
const { getIO } = require('../realtime/socket');

/**
 * Get the appropriate frontend URL based on environment
 * - Development: Uses FRONTEND_URL from .env (localhost:4000)
 * - Production: Uses FRONTEND_URL from .env.production (comrades360.co.ke)
 */
function getFrontendUrl() {
    const envUrl = process.env.FRONTEND_URL;
    const isProduction = process.env.NODE_ENV === 'production';

    // Production mode: use production URL
    if (isProduction) {
        return envUrl || 'https://comrades360.co.ke';
    }

    // Development mode: use localhost
    return envUrl || 'http://localhost:4000';
}

const siteUrl = getFrontendUrl();
/**
 * File-based diagnostic logging
 */
function logNotify(message) {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] ${message}\n`;
    try {
        // Use non-blocking async write to avoid event loop lag
        fs.promises.appendFile(path.join(__dirname, '../notification_debug.log'), logLine)
            .catch(err => console.warn('Deferred notification log write failed:', err.message));
        console.log(`🔔 ${message}`);
    } catch (e) {
        console.warn('Failed to initiate notification log write', e.message);
    }
}

/**
 * Universal helper to send a customer notification across all enabled channels
 */
async function sendCustomerNotificationAcrossChannels(templateKey, data, customerSource, order = null) {
    const orderNumber = order?.orderNumber || data.orderNumber || 'N/A';
    logNotify(`START: Event=${templateKey} | Order=${orderNumber}`);

    try {
        const [channels, messageRaw] = await Promise.all([
            getEnabledChannels(templateKey),
            getDynamicMessage(templateKey, data.defaultTemplate || '', data)
        ]);

        const logChannels = Object.entries(channels).filter(([_, v]) => v !== false).map(([k]) => k).join(', ');
        logNotify(`CONFIG: Enabled=${logChannels || 'NONE'}`);

        // 1. Resolve Customer Data (Self-Healing)
        let customer = customerSource || {};
        const userId = customer.id || order?.userId;

        if (!customer.phone || !customer.email) {
            if (userId) {
                logNotify(`SELF-HEAL: Fetching User ID ${userId}...`);
                const fullUser = await User.findByPk(userId);
                if (fullUser) {
                    const plainUser = fullUser.get ? fullUser.get({ plain: true }) : fullUser;
                    customer = {
                        ...plainUser,
                        ...customer,
                        phone: customer.phone || plainUser.phone,
                        email: customer.email || plainUser.email,
                        name: customer.name || plainUser.name,
                        id: customer.id || plainUser.id
                    };
                    logNotify(`SELF-HEAL: Resolved User=${customer.name}`);
                }
            } else if (order) {
                logNotify(`SELF-HEAL: No User ID, using direct order details (Marketing/Guest)`);
            }
        }

        let message = messageRaw;

        // Ensure multiline bulleted Items lists start on their own line even if a saved DB template has "Items: {itemsList}"
        message = message.replace(/Items:\s+(\* |• )/g, 'Items:\n$1');

        // --- Delivery Agent Payment Collection Safeguard ---
        // Override outdated DB templates like "Total to Pay: KES {totalAmount}" so delivery agents
        // never get instructed to collect cash for orders paid by voucher, wallet, loyalty, or prepay.
        if (data.agentPaymentSummaryBlock) {
            if (/^.*Total to Pay:\s*(?:KES\s*)?[^\n]*$/im.test(message)) {
                message = message.replace(/^.*Total to Pay:\s*(?:KES\s*)?[^\n]*$/im, data.agentPaymentSummaryBlock);
            } else if (!message.includes('Amount to Collect on Delivery')) {
                message += `\n\n${data.agentPaymentSummaryBlock}`;
            }
        }

        // --- Voucher & Payment Breakdown Guarantee ---
        // If a voucher or instant/prepaid payment was used and the DB template didn't include
        // the payment breakdown, insert it immediately below the Total line so every channel
        // clearly reflects Amount Paid, Remaining Balances, and Balance Due on Delivery.
        if (data.voucherSummaryBlock && !message.includes('Paid by Voucher') && !message.includes('Voucher Applied') && !message.includes('Balance Due on Delivery') && !message.includes('Amount Paid')) {
            if (/^.*Total[^\n]*$/m.test(message)) {
                message = message.replace(/^.*Total[^\n]*$/m, (line) => `${line}\n${data.voucherSummaryBlock}`);
            } else {
                message += `\n\n${data.voucherSummaryBlock}`;
            }
        }

        // --- Payment Details Guarantee (e.g. COD Mobile Money instructions) ---
        if (data.paymentInstructions && !message.includes(data.paymentInstructions)) {
            message += `\n\n${data.paymentInstructions}`;
        }

        // --- Tracking Link Guarantee ---
        // If a trackUrl was provided but the DB template didn't include {trackUrl},
        // always append it so customers always receive the link regardless of template customizations.
        if (data.trackUrl && !message.includes(data.trackUrl)) {
            message += `\n\n🔍 Track your order: ${data.trackUrl}`;
        }

        // --- Review Link Guarantee ---
        // Always include the review & rating link even if a saved DB template omits {reviewUrl}.
        if (data.reviewUrl && !message.includes(data.reviewUrl)) {
            message += `\n\n⭐ Rate & review your items:\n${data.reviewUrl}`;
        }

        // --- Initial Login Details Guarantee ---
        // Ensure newly approved guest users always receive their login credentials even if
        // an admin saved a custom roleApplicationApproved template without {nextSteps}/{loginDetailsSection}.
        if (data.loginDetailsBlock && (!data.tempPassword || !message.includes(String(data.tempPassword)))) {
            message += `\n\n${data.loginDetailsBlock}`;
        }

        // --- Quick Accept Link Guarantee ---
        // Same as above, ensure agents always get the quick accept link even if the DB template is outdated.
        if (data.quickAcceptUrl && !message.includes(data.quickAcceptUrl)) {
            message += `\n\n✅ ACCEPT TASK INSTANTLY:\n${data.quickAcceptUrl}`;
        }

        // --- Quick Reject Link Guarantee ---
        if (data.quickRejectUrl && !message.includes(data.quickRejectUrl)) {
            message += `\n\n❌ REJECT TASK INSTANTLY:\n${data.quickRejectUrl}`;
        }

        // Priority for phone/email: 
        // 1. Order direct (Guest/Marketing) -> This is critical as Marketing orders use req.body fields
        // 2. Resolved User (if available)
        const rawPhone = order?.customerPhone || order?.marketingPhone || customer.phone || order?.User?.phone;
        const rawEmail = order?.customerEmail || order?.marketingEmail || customer.email || order?.User?.email;

        // Strip placeholder values created when a user registers without phone/email
        const isPlaceholderPhone = !rawPhone || String(rawPhone).startsWith('nophone_') || String(rawPhone).startsWith('placeholder-');
        const isPlaceholderEmail = !rawEmail || String(rawEmail).startsWith('noemail_') || String(rawEmail).includes('@placeholder.local') || String(rawEmail).includes('@comrades360.placeholder');
        const customerPhone = isPlaceholderPhone ? null : rawPhone;
        const customerEmail = isPlaceholderEmail ? null : rawEmail;

        logNotify(`RECIPIENT: ID=${userId || 'GUEST'} | Phone=${customerPhone || 'MISSING'} | Email=${customerEmail || 'MISSING'}`);

        if (!customerPhone && !customerEmail && !userId) {
            logNotify(`ABORT: No contact details or User ID found.`);
            return;
        }

        const runWithTimeout = (promise, channelName) => {
            const timeout = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('TIMEOUT (10s)')), 10000)
            );
            return Promise.race([promise, timeout])
                .then(() => logNotify(`SUCCESS: ${channelName}`))
                .catch(e => logNotify(`FAILED: ${channelName} -> ${e.message}`));
        };

        const promises = [];

        // 1. In-App Notification
        if (channels.in_app !== false && (customer.id || userId)) {
            logNotify(`DISPATCH: Attempting In-App...`);
            promises.push(runWithTimeout(
                createNotification(
                    customer.id || userId,
                    data.title || 'Order Update',
                    message,
                    data.type || 'info'
                ),
                'In-App'
            ));
        }

        // 2. WhatsApp
        if (channels.whatsapp !== false && customerPhone) {
            logNotify(`DISPATCH: Attempting WhatsApp to ${customerPhone}...`);
            promises.push(runWithTimeout(
                sendMessage(customerPhone, message, 'whatsapp'),
                'WhatsApp'
            ));
        }

        // 3. SMS
        if (channels.sms !== false && customerPhone) {
            logNotify(`DISPATCH: Attempting SMS to ${customerPhone}...`);
            promises.push(runWithTimeout(
                sendMessage(customerPhone, message, 'sms'),
                'SMS'
            ));
        }

        // 4. Email
        if (channels.email !== false && customerEmail) {
            logNotify(`DISPATCH: Attempting Email to ${customerEmail}...`);
            promises.push(runWithTimeout(
                sendEmail(customerEmail, data.title || 'Order Update', message),
                'Email'
            ));
        }

        await Promise.allSettled(promises);
        logNotify(`FINISHED: All channels processed for ${orderNumber}\n`);

    } catch (err) {
        logNotify(`FATAL ERROR: ${err.message}`);
        console.error(`🚨 [Notification System Crash]`, err);
    }
}

/**
 * Create a notification for a user
 */
async function createNotification(userId, title, message, type = 'info') {
    try {
        const cleanMessage = stripWhatsAppFormatting(message);
        const notification = await Notification.create({
            userId,
            title,
            message: cleanMessage,
            type,
            read: false
        });

        // Emit real-time notification via Socket.IO
        try {
            const io = getIO();
            if (io) {
                console.log(`[Notification] Emitting real-time notification to user_${userId}`);
                io.to(`user_${userId}`).emit('notification:new', {
                    id: notification.id,
                    title,
                    message: cleanMessage,
                    type,
                    createdAt: notification.createdAt,
                    read: false
                });

                // Also emit a general data-update event for background sync
                io.emit('realtime:data-updated', { scope: 'notifications', userId });
            }
        } catch (socketErr) {
            console.error('[Notification] Socket emission failed:', socketErr.message);
        }

        return notification;
    } catch (error) {
        console.error('Error creating notification:', error);
        return null;
    }
}

/**
 * Notify delivery agent about new task assignment
 */
/**
 * Notify delivery agent about new task assignment across all channels (In-app, WhatsApp, SMS, Email)
 */
async function notifyDeliveryAgentAssignment(agentOrId, orderOrId, optionalOrderNumber, optionalDeliveryType, optionalTaskId) {
    let agent = agentOrId;
    if (typeof agentOrId !== 'object') {
        agent = await User.findByPk(agentOrId);
    }

    if (!agent) {
        logNotify(`ABORT: No agent found for ID ${typeof agentOrId === 'object' ? agentOrId.id : agentOrId}`);
        return null;
    }

    const order = typeof orderOrId === 'object' ? orderOrId : null;
    const orderNumber = order ? order.orderNumber : (optionalOrderNumber || orderOrId);
    const deliveryType = optionalDeliveryType || (order ? order.deliveryType : null);

    const typeLabels = {
        'warehouse_to_customer': 'Warehouse → Customer',
        'customer_to_warehouse': 'Customer → Warehouse',
        'seller_to_customer': 'Seller → Customer',
        'seller_to_warehouse': 'Seller → Warehouse',
        'warehouse_to_pickup_station': 'Warehouse → Pickup Station',
        'seller_to_pickup_station': 'Seller → Pickup Station',
        'customer_to_pickup_station': 'Customer → Pickup Station',
        'pickup_station_to_warehouse': 'Pickup Station → Warehouse'
    };

    // Extract extra details for the agent
    let itemsList = 'N/A';
    let totalAmount = '0';
    let pickupLocation = 'N/A';
    let deliveryLocation = 'N/A';
    let customerPhone = 'N/A';

    const { Order, OrderItem, Product, FastFood, Service, DeliveryTask, User, Warehouse, PickupStation } = require('../database/models.registry');

    // ALWAYS re-fetch order by ID with full OrderItems to guarantee items are loaded.
    // The passed-in order object often lacks the OrderItems association.
    let fullOrder = order;
    const orderId = order ? order.id : (typeof orderOrId !== 'object' ? orderOrId : null);
    if (orderId) {
        try {
            logNotify(`AGENT_NOTIFY: Fetching full order ID=${orderId} with OrderItems...`);
            const found = await Order.findByPk(orderId, {
                include: [
                    {
                        model: OrderItem,
                        as: 'OrderItems',
                        include: [
                            { model: Product, as: 'Product', attributes: ['name'], required: false },
                            { model: FastFood, as: 'FastFood', attributes: ['name'], required: false },
                            { model: Service, as: 'Service', attributes: ['title'], required: false }
                        ]
                    },
                    { model: User, as: 'seller', attributes: ['phone', 'name', 'businessName', 'businessAddress', 'campus', 'businessPhone'] },
                    { model: Warehouse, as: 'Warehouse', attributes: ['name', 'address', 'contactPhone'] },
                    { model: PickupStation, as: 'PickupStation', attributes: ['name', 'location', 'contactPhone'] },
                    { model: User, as: 'user', attributes: ['phone', 'name'] }
                ]
            });
            if (found) {
                fullOrder = found;
                logNotify(`AGENT_NOTIFY: Fetched order OK. OrderItems count=${found.OrderItems ? found.OrderItems.length : 0}`);
            } else {
                logNotify(`AGENT_NOTIFY: Order.findByPk(${orderId}) returned null`);
            }
        } catch (e) {
            logNotify(`AGENT_NOTIFY: FAILED to fetch full order: ${e.message}`);
            console.error('Failed to fetch full order for notification', e);
        }
    }

    if (fullOrder) {
        if (Array.isArray(fullOrder.OrderItems) && fullOrder.OrderItems.length > 0) {
            itemsList = fullOrder.OrderItems.map(i => {
                const name = i.Product?.name || i.FastFood?.name || i.Service?.title || i.name || 'Item';
                const price = i.price ? ` - KES ${i.price}` : '';
                return `* ${name} x${i.quantity || 1}${price}`;
            }).join('\n');
        } else if (fullOrder.itemsCount || fullOrder.items) {
            itemsList = `${fullOrder.itemsCount || fullOrder.items} items`;
        }

        const voucherVal = Number(fullOrder.voucherAmount || 0);
        const amountDueVal = Number(fullOrder.total || 0);
        const actualOrderTotal = Number((amountDueVal + voucherVal).toFixed(2));
        const hasVoucher = Boolean(fullOrder.voucherCode && voucherVal > 0);
        const isLoyaltyPointsPaid = fullOrder.paymentMethod === 'loyalty_points';
        const isWalletPaid = fullOrder.paymentMethod === 'wallet';
        const isPaidVoucherFlag = fullOrder.paymentSubType === 'voucher' && String(fullOrder.paymentMethod || '').toLowerCase().includes('voucher');
        const isPrepaidSettled = Boolean(fullOrder.paymentConfirmed) || isWalletPaid || isLoyaltyPointsPaid || (hasVoucher && amountDueVal <= 0);

        let agentPaymentSummaryBlock = '';
        if (isLoyaltyPointsPaid && isPrepaidSettled) {
            agentPaymentSummaryBlock =
                `Order Amount: KES ${actualOrderTotal.toLocaleString()}\n` +
                `🎁 Payment: Paid by Loyalty Points\n` +
                `💵 Amount to Collect on Delivery: KES 0 (FULLY PAID — Do NOT collect cash)`;
            totalAmount = `0 (FULLY PAID via Loyalty Points — Do NOT collect cash)`;
        } else if (hasVoucher) {
            if (isPrepaidSettled || amountDueVal <= 0) {
                const remainderLine = amountDueVal > 0
                    ? `\n✅ Remaining Balance: KES ${amountDueVal.toLocaleString()} (Prepaid)`
                    : '';
                agentPaymentSummaryBlock =
                    `Order Amount: KES ${actualOrderTotal.toLocaleString()}\n` +
                    `🎟️ Paid by Voucher (${fullOrder.voucherCode}): - KES ${voucherVal.toLocaleString()}${remainderLine}\n` +
                    `💵 Amount to Collect on Delivery: KES 0 (FULLY PAID — Do NOT collect cash)`;
                totalAmount = `0 (FULLY PAID by Voucher — Do NOT collect cash)`;
            } else {
                agentPaymentSummaryBlock =
                    `Order Amount: KES ${actualOrderTotal.toLocaleString()}\n` +
                    `🎟️ Paid by Voucher (${fullOrder.voucherCode}): - KES ${voucherVal.toLocaleString()}\n` +
                    `💵 Amount to Collect on Delivery: KES ${amountDueVal.toLocaleString()} (Collect balance on delivery)`;
                totalAmount = `${amountDueVal.toLocaleString()} (Order: KES ${actualOrderTotal.toLocaleString()}, Voucher: -KES ${voucherVal.toLocaleString()}, Collect Balance: KES ${amountDueVal.toLocaleString()})`;
            }
        } else if (isWalletPaid) {
            agentPaymentSummaryBlock =
                `Order Amount: KES ${actualOrderTotal.toLocaleString()}\n` +
                `👛 Payment: Paid by Internal Wallet\n` +
                `💵 Amount to Collect on Delivery: KES 0 (FULLY PAID — Do NOT collect cash)`;
            totalAmount = `0 (FULLY PAID via Wallet — Do NOT collect cash)`;
        } else if (isPrepaidSettled) {
            const paidLabel = isPaidVoucherFlag ? 'Stored-Value Voucher' : 'Prepaid';
            agentPaymentSummaryBlock =
                `Order Amount: KES ${actualOrderTotal.toLocaleString()}\n` +
                `✅ Payment: ${paidLabel}\n` +
                `💵 Amount to Collect on Delivery: KES 0 (FULLY PAID — Do NOT collect cash)`;
            totalAmount = `0 (FULLY PAID — Do NOT collect cash)`;
        } else {
            agentPaymentSummaryBlock = `💵 Amount to Collect on Delivery: KES ${actualOrderTotal.toLocaleString()} (Collect on delivery)`;
            totalAmount = `${actualOrderTotal.toLocaleString()} (Collect on delivery)`;
        }
        fullOrder._agentPaymentSummaryBlock = agentPaymentSummaryBlock;
        deliveryLocation = fullOrder.deliveryAddress || fullOrder.marketingDeliveryAddress || 'Selected Location';
        customerPhone = fullOrder.customerPhone || fullOrder.user?.phone || 'N/A';
    }

    // Use caller-supplied taskId immediately (eliminates race condition where task
    // was just created in a transaction and may not yet be visible to a separate query).
    let taskIdForLink = optionalTaskId || null;
    // Try to get pickup location and updated delivery location from DeliveryTask
    try {
        const orderIdToSearch = fullOrder ? fullOrder.id : (typeof orderOrId !== 'object' ? orderOrId : null);
        if (orderIdToSearch) {
            const task = await DeliveryTask.findOne({
                where: {
                    orderId: orderIdToSearch,
                    deliveryAgentId: agent.id
                },
                order: [['createdAt', 'DESC']]
            });
            if (task) {
                // If caller didn't supply taskId, use the one from DB
                if (!taskIdForLink) taskIdForLink = task.id;
                if (task.pickupLocation) pickupLocation = task.pickupLocation;
                if (task.deliveryLocation) deliveryLocation = task.deliveryLocation;
            }
        }
    } catch (e) {
        console.error("Failed to fetch delivery task for agent notification", e);
        // taskIdForLink still has the caller-supplied value, so links will still work
    }

    // Fallback logic to derive pickup location if still missing
    if (pickupLocation === 'N/A' && fullOrder) {
        if (deliveryType === 'seller_to_customer' || deliveryType === 'seller_to_warehouse' || deliveryType === 'seller_to_pickup_station') {
            const seller = fullOrder.seller;
            if (seller) {
                pickupLocation = [seller.businessName, seller.businessAddress].filter(Boolean).join(', ') || seller.name || 'Seller Location';
                if (seller.businessPhone || seller.phone) pickupLocation += ` (${seller.businessPhone || seller.phone})`;
            } else {
                pickupLocation = 'Seller Location';
            }
        } else if (deliveryType === 'warehouse_to_customer' || deliveryType === 'warehouse_to_pickup_station' || deliveryType === 'warehouse_to_seller') {
            const warehouse = fullOrder.Warehouse;
            if (warehouse) {
                pickupLocation = `${warehouse.name} - ${warehouse.address || ''}`;
                if (warehouse.contactPhone) pickupLocation += ` (${warehouse.contactPhone})`;
            } else {
                pickupLocation = 'Warehouse';
            }
        } else if (deliveryType === 'pickup_station_to_customer' || deliveryType === 'pickup_station_to_warehouse') {
            const station = fullOrder.PickupStation;
            if (station) {
                pickupLocation = `${station.name} - ${station.location || ''}`;
                if (station.contactPhone) pickupLocation += ` (${station.contactPhone})`;
            } else {
                pickupLocation = 'Pickup Station';
            }
        } else if (deliveryType === 'customer_to_warehouse' || deliveryType === 'customer_to_pickup_station') {
            pickupLocation = fullOrder.deliveryAddress || fullOrder.marketingDeliveryAddress || 'Customer Address';
            if (fullOrder.customerPhone) pickupLocation += ` (${fullOrder.customerPhone})`;
        }
    }

    const isFastfood = fullOrder?.OrderItems?.some(i => i.fastFoodId != null) || false;
    const timeoutMsg = isFastfood ? "15 minutes" : "30 minutes";
    const dashboardUrl = `${process.env.FRONTEND_URL || 'https://comrades360.co.ke'}/dashboard/delivery`;

    let quickAcceptUrl = '';
    let quickRejectUrl = '';
    if (taskIdForLink && agent && agent.id) {
        const crypto = require('crypto');
        const secret = process.env.JWT_SECRET || 'fallback_secret';
        const token = crypto.createHmac('sha256', secret)
            .update(taskIdForLink.toString() + agent.id.toString())
            .digest('hex');
        const backendUrl = process.env.BACKEND_URL || (process.env.BASE_URL ? process.env.BASE_URL.replace(/\/api$/, '') : 'https://comrades360.co.ke');
        quickAcceptUrl = `${backendUrl}/api/quick-action/accept?taskId=${taskIdForLink}&agentId=${agent.id}&token=${token}`;
        quickRejectUrl = `${backendUrl}/api/quick-action/reject?taskId=${taskIdForLink}&agentId=${agent.id}&token=${token}`;
    }

    const defaultTemplate = `You have been assigned a new delivery task for order #{orderNumber}. 🚚\n\nType: {deliveryType}\nItems: {itemsList}\nTotal to Pay: KES {totalAmount}\nPickup Point: {pickupLocation}\nDrop-off: {deliveryLocation}\nCustomer Phone: {customerPhone}\n\n⚠️ PLEASE ACCEPT WITHIN ${timeoutMsg} TO AVOID AUTOMATIC REASSIGNMENT.\n\n✅ ACCEPT TASK INSTANTLY:\n{quickAcceptUrl}\n\n❌ REJECT TASK INSTANTLY:\n{quickRejectUrl}\n\n💻 Manage Task in Dashboard:\n{dashboardUrl}`;

    // We use sendCustomerNotificationAcrossChannels but pass the agent as the recipient
    // and explicitly set the template key to 'agentTaskAssigned'
    await sendCustomerNotificationAcrossChannels('agentTaskAssigned', {
        orderNumber,
        deliveryType: typeLabels[deliveryType] || deliveryType,
        itemsList,
        totalAmount,
        agentPaymentSummaryBlock: fullOrder?._agentPaymentSummaryBlock || '',
        pickupLocation,
        deliveryLocation,
        customerPhone,
        dashboardUrl,
        quickAcceptUrl,
        quickRejectUrl,
        title: 'New Delivery Task Assigned',
        type: 'info',
        defaultTemplate
    }, agent, null); // We pass order=null so it doesn't accidentally use customer phone/email

    return true;
}

/**
 * Notify admin when agent rejects a task
 */
async function notifyAdminTaskRejection(orderId, orderNumber, agentName, reason) {
    const admins = await User.findAll({
        where: { role: ['admin', 'super_admin', 'superadmin'] }
    });

    const message = await getDynamicMessage('adminTaskRejected',
        `Delivery agent {agentName} rejected task for order #{orderNumber}. Reason: {reason}`,
        { agentName, orderNumber, reason }
    );

    for (const admin of admins) {
        await createNotification(
            admin.id,
            'Delivery Task Rejected',
            message,
            'warning'
        );
    }
}

/**
 * Resolve configured Mobile Money payment details for Cash on Delivery (Mobile Money / Pay to Rider).
 * Priority: dedicated paybillOrTill on cash_on_delivery -> enabled mpesa_till -> enabled mpesa_paybill.
 */
async function resolveCodMobileMoneyDetails(order) {
    if (!order) return null;
    const isCodMobileMoney =
        String(order.paymentType || '').toLowerCase() === 'cash_on_delivery' &&
        String(order.paymentSubType || '').toLowerCase() === 'mpesa';
    const amountDue = Number(order.total || 0);
    if (!isCodMobileMoney || order.paymentConfirmed || amountDue <= 0) {
        return null;
    }

    try {
        const methods = await PaymentMethod.findAll({
            where: { code: ['cash_on_delivery', 'mpesa_till', 'mpesa_paybill'] },
            attributes: ['code', 'name', 'isEnabled', 'paybillOrTill', 'accountNumber', 'accountName']
        });

        const byCode = new Map(methods.map((m) => [m.code, m]));
        const cod = byCode.get('cash_on_delivery');
        const till = byCode.get('mpesa_till');
        const paybill = byCode.get('mpesa_paybill');

        const chosen =
            (cod?.paybillOrTill ? cod : null) ||
            (till?.isEnabled !== false && till?.paybillOrTill ? till : null) ||
            (paybill?.isEnabled !== false && paybill?.paybillOrTill ? paybill : null);

        if (!chosen?.paybillOrTill) return null;

        const isPaybill = Boolean(chosen.accountNumber);
        return {
            methodName: chosen.name || (isPaybill ? 'M-Pesa Paybill' : 'M-Pesa Buy Goods Till'),
            type: isPaybill ? 'paybill' : 'till',
            number: String(chosen.paybillOrTill).trim(),
            accountNumber: isPaybill ? String(chosen.accountNumber).trim() : null,
            accountName: chosen.accountName ? String(chosen.accountName).trim() : 'COMRADES360',
            amount: amountDue
        };
    } catch (err) {
        console.warn('[resolveCodMobileMoneyDetails] Failed to load PaymentMethod config:', err.message);
        return null;
    }
}

function formatCodMobileMoneyInstructions(details, orderNumber) {
    if (!details) return '';
    const amountFormatted = Number(details.amount || 0).toLocaleString();
    if (details.type === 'paybill') {
        return [
            `📱 Mobile Money Payment Details (Order #${orderNumber}):`,
            `Paybill Number: ${details.number}`,
            `Account Number: ${details.accountNumber}`,
            `Account Name: ${details.accountName}`,
            `Amount: KES ${amountFormatted}`,
            `Please pay upon delivery/handover and confirm the recipient name shows ${details.accountName}.`
        ].join('\n');
    }
    return [
        `📱 Mobile Money Payment Details (Order #${orderNumber}):`,
        `Lipa na M-Pesa -> Buy Goods Till: ${details.number}`,
        `Account Name: ${details.accountName}`,
        `Amount: KES ${amountFormatted}`,
        `Please pay upon delivery/handover and confirm the recipient name shows ${details.accountName}.`
    ].join('\n');
}

/**
 * Notify customer that the order has been placed (Structured receipt format)
 */
async function notifyCustomerOrderPlaced(order, customer, itemsCount, itemNames, referralCode = null) {
    const deliveryMethod = order.deliveryMethod === 'pick_station' ? 'Pickup Station' : 'Home Delivery';
    const name = customer?.name || order.customerName || 'Customer';
    const phone = customer?.phone || order.customerPhone;
    const customerInfo = `${name}${phone ? (', ' + phone) : ''}`;
    const deliveryLocation = order.deliveryMethod === 'pick_station'
        ? (order.pickStation || 'N/A')
        : (order.deliveryAddress || order.marketingDeliveryAddress || 'N/A');

    const deliveryFeeVal = Number(order.deliveryFee || 0);
    const deliveryFee = deliveryFeeVal > 0 ? deliveryFeeVal.toLocaleString() : '0';
    const discountVal = Number(order.discountAmount || 0);
    const voucherVal = Number(order.voucherAmount || 0);
    const amountDueVal = Number(order.total || 0);
    const actualOrderTotal = Number((amountDueVal + voucherVal).toFixed(2));
    const preDiscountSubtotal = actualOrderTotal + discountVal - Number(order.deliveryFee || 0);
    const subtotal = preDiscountSubtotal.toLocaleString();
    const trackUrl = `${siteUrl}/track/${order.orderNumber}`;

    const isWalletOrder = order.paymentMethod === 'wallet';
    const isLoyaltyOrder = order.paymentMethod === 'loyalty_points';
    const isVoucherFull = voucherVal > 0 && amountDueVal <= 0;
    const isOrderSettled = Boolean(order.paymentConfirmed) || isVoucherFull || isWalletOrder || isLoyaltyOrder;
    const balanceDueOnDeliveryVal = isOrderSettled ? 0 : amountDueVal;

    const paymentMethodLabel = isVoucherFull
        ? `Stored-Value Voucher (${order.voucherCode})`
        : isWalletOrder
            ? (voucherVal > 0 ? `Voucher (${order.voucherCode}) + Comrades360 Wallet` : 'Comrades360 Internal Wallet')
            : isLoyaltyOrder
                ? (voucherVal > 0 ? `Voucher (${order.voucherCode}) + Loyalty Points` : 'Loyalty Points')
                : (order.paymentConfirmed && order.paymentType === 'prepay')
                    ? (voucherVal > 0 ? `Voucher (${order.voucherCode}) + Prepaid` : `${order.paymentMethod || 'Prepay'} - Paid`)
                    : `${order.paymentMethod || 'N/A'} - ${order.paymentType || 'N/A'}`;

    const codMobileMoneyDetails = isOrderSettled ? null : await resolveCodMobileMoneyDetails(order);
    const paymentInstructions = formatCodMobileMoneyInstructions(codMobileMoneyDetails, order.orderNumber);

    // Fetch live post-deduction wallet/voucher balances (preferring committed balances attached on order)
    let remainingVoucherCredit = order._paymentBalances?.voucherRemainingBalance;
    if (voucherVal > 0 && remainingVoucherCredit == null && order.voucherCode) {
        try {
            const voucherRecord = await Voucher.findOne({
                where: { code: order.voucherCode },
                attributes: ['currentBalance']
            });
            remainingVoucherCredit = Number(voucherRecord?.currentBalance || 0);
        } catch (vErr) {
            console.warn('[notifyCustomerOrderPlaced] Could not fetch remaining voucher balance:', vErr.message);
        }
    }

    let remainingWalletCredit = order._paymentBalances?.walletRemainingBalance;
    if (isWalletOrder && remainingWalletCredit == null && order.userId) {
        try {
            const { Wallet } = require('../database/models.registry');
            const walletRecord = await Wallet.findOne({
                where: { userId: order.userId },
                attributes: ['balance']
            });
            if (walletRecord) {
                remainingWalletCredit = Number(walletRecord.balance || 0);
            }
        } catch (wErr) {
            console.warn('[notifyCustomerOrderPlaced] Could not fetch remaining wallet balance:', wErr.message);
        }
    }

    // Build discount, voucher, and payment settlement sections for notifications
    let discountSection = '';
    if (discountVal > 0) {
        discountSection = `\n🎉 Promo Discount: - KES ${discountVal.toLocaleString()}${order.promoCode ? ` (Code: ${order.promoCode})` : ''}`;
    }

    let voucherSummaryBlock = '';
    let voucherSection = '';
    const settledRemainderLabel = isWalletOrder
        ? 'Comrades360 Wallet'
        : isLoyaltyOrder
            ? 'Loyalty Points'
            : 'Prepay';

    if (voucherVal > 0) {
        const voucherLines = [
            `🎟️ Paid by Voucher${order.voucherCode ? ` (${order.voucherCode})` : ''}: - KES ${voucherVal.toLocaleString()}`
        ];

        if (Number(remainingVoucherCredit) > 0) {
            voucherLines.push(`💳 Voucher Balance Remaining: KES ${Number(remainingVoucherCredit).toLocaleString()}`);
        } else if (remainingVoucherCredit === 0) {
            voucherLines.push(`💳 Voucher Balance Remaining: KES 0 (Fully Redeemed)`);
        }

        if (amountDueVal <= 0) {
            voucherLines.push(`✅ Balance Due on Delivery: KES 0 (Fully Paid by Voucher)`);
        } else if (isOrderSettled) {
            voucherLines.push(`✅ Remaining Balance (Paid via ${settledRemainderLabel}): KES ${amountDueVal.toLocaleString()}`);
            if (isWalletOrder && remainingWalletCredit != null) {
                voucherLines.push(`💼 Wallet Balance Remaining: KES ${Number(remainingWalletCredit).toLocaleString()}`);
            }
            voucherLines.push(`✅ Balance Due on Delivery: KES 0 (Fully Paid)`);
        } else {
            voucherLines.push(`💵 Balance Due on Delivery: KES ${amountDueVal.toLocaleString()}`);
        }

        voucherSummaryBlock = voucherLines.join('\n');
        voucherSection = `\n${voucherSummaryBlock}`;
    } else if (isOrderSettled && actualOrderTotal > 0) {
        const paidLines = [
            `✅ Amount Paid (${settledRemainderLabel}): KES ${actualOrderTotal.toLocaleString()}`
        ];
        if (isWalletOrder && remainingWalletCredit != null) {
            paidLines.push(`💼 Wallet Balance Remaining: KES ${Number(remainingWalletCredit).toLocaleString()}`);
        }
        paidLines.push(`✅ Balance Due on Delivery: KES 0 (Fully Paid)`);
        voucherSummaryBlock = paidLines.join('\n');
        voucherSection = `\n${voucherSummaryBlock}`;
    }

    // For guest customers (no account) on direct/marketing orders, include a signup link
    // pre-filled with the marketer's referral code so they can register and claim this order.
    const isGuestCustomer = !order.userId && !customer?.id;
    const marketerRefCode = referralCode || order.marketerReferralCode;
    const signupUrl = isGuestCustomer && marketerRefCode
        ? `${siteUrl}/register?ref=${marketerRefCode}`
        : isGuestCustomer
            ? `${siteUrl}/register`
            : null;

    const defaultTemplate = signupUrl
        ? `Hello {name}, your order #{orderNumber} has been placed successfully! 🛍️\n\nItems:\n{itemsList}\nDelivery Fee: KES {deliveryFee}${discountVal > 0 ? '{discountSection}' : ''}\n\nTotal: KES {total}${voucherSection ? '{voucherSection}' : ''}\n\nPayment: {paymentMethod}\n\nDelivery Information:\nMethod: {deliveryMethod}\nLocation: {deliveryLocation}\n\n🔍 Track your order: {trackUrl}\n\n👤 Don't have an account yet? Create one to manage all your orders:\n{signupUrl}`
        : `Hello {name}, your order #{orderNumber} has been placed successfully! 🛍️\n\nItems:\n{itemsList}\nDelivery Fee: KES {deliveryFee}${discountVal > 0 ? '{discountSection}' : ''}\n\nTotal: KES {total}${voucherSection ? '{voucherSection}' : ''}\n\nPayment: {paymentMethod}\n\nDelivery Information:\nMethod: {deliveryMethod}\nLocation: {deliveryLocation}\n\nThank you for shopping with Comrades360! \n\nTrack your order here: {trackUrl}`;


    await sendCustomerNotificationAcrossChannels('orderPlaced', {
        name: name,
        orderNumber: order.orderNumber,
        itemsList: itemNames || `${itemsCount} items`,
        subtotal,
        deliveryFee,
        discountSection,
        voucherSection,
        voucherSummaryBlock,
        total: actualOrderTotal.toLocaleString(),
        amountDue: balanceDueOnDeliveryVal.toLocaleString(),
        paymentMethod: paymentMethodLabel,
        deliveryMethod,
        deliveryLocation,
        paymentInstructions,
        trackUrl,
        signupUrl,
        phone: phone,
        email: customer?.email || order.customerEmail,
        title: 'Order Placed 🛍️',
        type: 'success',
        defaultTemplate
    }, customer, order);
}

/**
 * Notify customer that seller confirmed the order
 */
async function notifyCustomerSellerConfirmed(order, seller) {
    const sellerName = seller?.businessName || seller?.name || 'The Seller';
    const trackUrl = `${siteUrl}/track/${order.orderNumber}`;
    const defaultTemplate = `Hello {name}, good news! 🥗\n\nYour order #{orderNumber} has been confirmed by {sellerName} and is now being prepared.\n\nWe will notify you once it is handed over to our delivery agent.\n\n🔍 Track your order:\n{trackUrl}\n\nThank you for choosing Comrades360!`;

    await sendCustomerNotificationAcrossChannels('sellerConfirmed', {
        name: order.User?.name || order.customerName || 'Customer',
        orderNumber: order.orderNumber,
        sellerName,
        trackUrl,
        title: 'Order Confirmed! 🥗',
        type: 'success',
        defaultTemplate
    }, { id: order.userId }, order);
}

/**
 * Notify customer that driver is out for delivery
 */
async function notifyCustomerOutForDelivery(order, agent) {
    const trackUrl = `${siteUrl}/track/${order.orderNumber}`;
    const defaultTemplate = `Your order #{orderNumber} is on its way! 🚚\n\nHello {name}, your package has been collected by {agentName} ({agentPhone}) and is in transit.\n\nDelivery Information:\nMethod: {deliveryMethod}\nLocation: {deliveryAddress}\n\n🔍 Live tracking:\n{trackUrl}\n\nPlease stay reachable for a smooth delivery!`;

    await sendCustomerNotificationAcrossChannels('orderInTransit', {
        name: order.User?.name || order.customerName || 'Customer',
        orderNumber: order.orderNumber,
        agentName: agent.name,
        agentPhone: agent.phone || 'N/A',
        deliveryMethod: order.deliveryMethod === 'pick_station' ? 'Pickup Station' : 'Home Delivery',
        deliveryAddress: order.deliveryAddress || order.marketingDeliveryAddress || 'Selected Location',
        trackUrl,
        title: 'Order In Transit 🚚',
        type: 'info',
        defaultTemplate
    }, { id: order.userId }, order);
}

/**
 * Notify customer that order is ready at pick station
 */
async function notifyCustomerReadyForPickupStation(order, station) {
    const trackUrl = `${siteUrl}/track/${order.orderNumber}`;
    const defaultTemplate = `Your order #{orderNumber} is ready for collection! 📦\n\nHello {name}, your items have arrived at the pickup location and are ready for you.\n\nPickup Details:\nStation: {stationName}\nLocation: {stationLocation}\nContact: {stationPhone}\n\n🔍 View order status:\n{trackUrl}\n\nSee you soon at Comrades360!`;

    await sendCustomerNotificationAcrossChannels('orderReadyPickup', {
        name: order.User?.name || order.customerName || 'Customer',
        orderNumber: order.orderNumber,
        stationName: station.name,
        stationLocation: station.location || station.address || 'N/A',
        stationPhone: station.phone || 'N/A',
        trackUrl,
        type: 'success',
        defaultTemplate,
        phone: order.customerPhone,
        email: order.customerEmail
    }, { id: order.userId, name: order.customerName, phone: order.customerPhone, email: order.customerEmail }, order);
}

/**
 * Notify customer that the agent has arrived
 */
async function notifyCustomerAgentArrived(order, agent) {
    const defaultTemplate = `Your delivery agent {agentName} has arrived at your location! 📍\n\nPlease meet them to collect your order #{orderNumber}.\nAgent Phone: {phone}`;

    await sendCustomerNotificationAcrossChannels('agentArrived', {
        name: order.User?.name || order.customerName || 'Customer',
        agentName: agent.name,
        orderNumber: order.orderNumber,
        phone: agent.phone || 'N/A',
        type: 'success',
        defaultTemplate,
        phone: order.customerPhone,
        email: order.customerEmail
    }, { id: order.userId, name: order.customerName, phone: order.customerPhone, email: order.customerEmail }, order);
}

/**
 * Notify customer that the order has been cancelled
 */
async function notifyCustomerOrderCancelled(order, reason) {
    const defaultTemplate = `Order Notification: Cancellation ❌\n\nHello {name}, we regret to inform you that order #{orderNumber} has been cancelled.\n\nCancellation Details:\nReason: {reason}\n\nWe apologize for the inconvenience and hope to serve you again soon.`;

    await sendCustomerNotificationAcrossChannels('orderCancelled', {
        name: order.User?.name || order.customerName || 'Customer',
        orderNumber: order.orderNumber,
        reason: reason || 'N/A',
        title: 'Order Cancelled ❌',
        type: 'alert',
        defaultTemplate,
        phone: order.customerPhone,
        email: order.customerEmail
    }, { id: order.userId, name: order.customerName, phone: order.customerPhone, email: order.customerEmail }, order);
}



/**
 * Notify customer that the order has been collected by the delivery agent.
 * This is a combined notification (replaces separate "agent accepted" + "collected" messages).
 * Includes: agent name, agent contact phone, tracking link. No status update text.
 */
async function notifyCustomerOrderCollected(order, agent) {
    const trackUrl = `${siteUrl}/track/${order.orderNumber}`;
    const defaultTemplate = `Hello {name}, your order #{orderNumber} has been collected by our delivery agent {agentName} and is now in transit. 🚚\n\nPlease expect a call via {agentPhone}.\n\n🔍 Track your order:\n{trackUrl}\n\nThank you for choosing Comrades360!`;

    await sendCustomerNotificationAcrossChannels('orderCollected', {
        name: order.User?.name || order.customerName || 'Customer',
        orderNumber: order.orderNumber,
        agentName: agent.name,
        agentPhone: agent.phone || 'N/A',
        trackUrl,
        title: 'Order Collected 🚚',
        type: 'success',
        defaultTemplate
    }, { id: order.userId, name: order.customerName, phone: order.customerPhone, email: order.customerEmail }, order);
}

/**
 * Notify customer about delivery status update (Legacy generic fallback)
 */
/**
 * Notify customer about delivery status update across all channels
 */
async function notifyCustomerDeliveryUpdate(customerId, orderNumber, status, message, order = null) {
    const statusTitles = {
        'accepted': 'Delivery Accepted',
        'collected': 'Order Collected 📦',
        'in_progress': 'Delivery In Progress',
        'in_transit': 'Order In Transit 🚚',
        'completed': 'Delivery Completed ✅',
        'delivered': 'Order Delivered ✅',
        'failed': 'Delivery Failed ❌'
    };

    const title = statusTitles[status] || 'Delivery Update';
    const defaultTemplate = message || `Hello, your order #{orderNumber} status has been updated to: {status}.`;

    // Attempt to send across all channels
    await sendCustomerNotificationAcrossChannels('deliveryUpdate', {
        orderNumber,
        status: status.replace(/_/g, ' '),
        message: defaultTemplate,
        title,
        type: status === 'completed' || status === 'delivered' ? 'success' : status === 'failed' ? 'alert' : 'info',
        defaultTemplate
    }, { id: customerId }, order);
}

/**
 * Notify customer that their account has been created by a marketer
 */
async function notifyCustomerMarketerCreated(userOrId, tempPassword, loginIdentifier, marketerName = 'A Marketer') {
    // Accept either a full User object (fast path, no extra DB query) or a plain userId
    let user;
    if (userOrId && typeof userOrId === 'object' && userOrId.id) {
        user = userOrId;
    } else {
        user = await User.findByPk(userOrId);
    }
    const customerName = user?.name || 'Customer';
    const userId = user?.id || userOrId;

    const verificationUrl = user?.customerVerificationToken
        ? `${getFrontendUrl()}/verify-account?token=${user.customerVerificationToken}`
        : null;

    const defaultTemplate = verificationUrl
        ? `Hello {name}, your Comrades360 account has been created by {marketerName}! 🎉\n\n✨ WELCOME TO COMRADES360 ✨\nYour premier marketplace for products, fast food, and services - all in one place!\n\n⚠️ IMPORTANT: VERIFY YOUR ACCOUNT WITHIN 30 DAYS\nClick here to verify:\n{verificationUrl}\n\n🔐 Your temporary password: {tempPassword}\n📱 Login here: {loginUrl}\n\n💡 What you can do on Comrades360:\n✅ Shop from verified sellers\n✅ Order delicious fast food\n✅ Book professional services\n✅ Track orders in real-time\n✅ Earn loyalty points\n\n⚠️ Note: Unverified accounts will be automatically deleted after 30 days.\n\nWelcome to the Comrades360 family! 🛍️`
        : `Hello {name}, your Comrades360 account has been successfully created by {marketerName}! 🎉\n\n✨ WELCOME TO COMRADES360 ✨\nYour premier marketplace for products, fast food, and services - all in one place!\n\n🔐 Your temporary password: {tempPassword}\n📱 Login here: {loginUrl}\n\n💡 What you can do on Comrades360:\n✅ Shop from verified sellers\n✅ Order delicious fast food\n✅ Book professional services\n✅ Track orders in real-time\n✅ Earn loyalty points\n\nPlease change your password immediately after your first login to secure your account.\n\nWelcome to the Comrades360 family! 🛍️`;

    const loginUrl = `${getFrontendUrl()}/login`;

    await sendCustomerNotificationAcrossChannels('WELCOME_MARKETER_CREATED', {
        name: customerName,
        marketerName,
        loginIdentifier,
        tempPassword,
        loginUrl,
        verificationUrl: verificationUrl || loginUrl,
        title: verificationUrl ? 'Verify Your Comrades360 Account! 🎉' : 'Your Comrades360 Account! 🛍️',
        type: 'success',
        defaultTemplate
    }, user || { id: userId });
}

/**
 * Notify customer that their account was created via Google and provide temp password
 */
async function notifyCustomerGoogleSignup(user, tempPassword) {
    const defaultTemplate = `Welcome to Comrades360! 🌟\n\nHello {name}, you have successfully joined our community using Google.\n\nIf you ever want to log in without Google, your temporary password is:\n\n{tempPassword}\n\nWe recommend changing this in your account settings after your first login.\n\nThank you for choosing Comrades360!`;

    await sendCustomerNotificationAcrossChannels('googleWelcome', {
        name: user.name || 'Friend',
        tempPassword,
        title: 'Welcome to Comrades360! 🌟',
        type: 'success',
        defaultTemplate
    }, user);
}

/**
 * Notify marketer that they have successfully placed an order for a customer
 */
async function notifyMarketerOrderPlaced(order, marketer, customerName, commissionAmount) {
    if (!marketer || !order) return;

    const commission = commissionAmount || order.totalCommission || '0';
    const voucherVal = Number(order.voucherAmount || 0);
    const amountDueVal = Number(order.total || 0);
    const actualOrderTotal = Number((amountDueVal + voucherVal).toFixed(2));
    const total = actualOrderTotal.toLocaleString();
    const voucherSummaryBlock = voucherVal > 0
        ? [
            `🎟️ Paid by Voucher${order.voucherCode ? ` (${order.voucherCode})` : ''}: - KES ${voucherVal.toLocaleString()}`,
            order.paymentConfirmed || amountDueVal <= 0
                ? (amountDueVal > 0
                    ? `✅ Remaining Balance: KES ${amountDueVal.toLocaleString()} (Fully Paid)`
                    : `✅ Balance Due on Delivery: KES 0 (Fully Paid by Voucher)`)
                : `💵 Balance Due on Delivery: KES ${amountDueVal.toLocaleString()}`
        ].join('\n')
        : '';

    const defaultTemplate = `Success! 🚀 You have successfully placed order #{orderNumber} for {customerName}.\n\nTotal Amount: KES {total}${voucherSummaryBlock ? '\n{voucherSection}' : ''}\nYour Commission: KES {commission}\nItems: {itemsCount}\n\nKeep growing your network on Comrades360!`;

    await sendCustomerNotificationAcrossChannels('marketerOrderPlaced', {
        name: marketer.name || 'Marketer',
        orderNumber: order.orderNumber,
        customerName: customerName || order.customerName || 'your customer',
        total,
        voucherSection: voucherSummaryBlock,
        voucherSummaryBlock,
        commission: Number(commission).toLocaleString(),
        itemsCount: order.items || order.itemsCount || 'the selected items',
        title: 'Order Placed Successfully! 🚀',
        type: 'success',
        defaultTemplate
    }, marketer, null); // We pass null as order here because we want to notify the MARKETER directly using their details
}

/**
 * Notify seller about stock events (low stock or out of stock)
 */
async function notifySellerStockEvent(product, type) {
    if (!product) return;

    // Resolve seller
    let seller = product.seller;
    if (!seller && product.sellerId) {
        seller = await User.findByPk(product.sellerId);
    }

    if (!seller) {
        logNotify(`ABORT: No seller found for product ${product.id} stock event.`);
        return;
    }

    const isOutOfStock = type === 'out_of_stock';
    const templateKey = isOutOfStock ? 'productOutOfStock' : 'productLowStock';
    const title = isOutOfStock ? '🚫 Product Out of Stock' : '⚠️ Low Stock Warning';
    const defaultTemplate = isOutOfStock
        ? `🚨 Alert! Your product "{name}" is now OUT OF STOCK.\n\nIt has been automatically hidden from public listings to prevent overselling.\n\nPlease restock as soon as possible to resume sales.`
        : `⚠️ Warning: Your product "{name}" is running low on stock.\n\nCurrent stock: {stock}\nThreshold: {threshold}\n\nConsider restocking soon to avoid service interruption.`;

    await sendCustomerNotificationAcrossChannels(templateKey, {
        name: product.name,
        stock: product.stock,
        threshold: product.lowStockThreshold || 5,
        title,
        type: isOutOfStock ? 'warning' : 'info',
        defaultTemplate
    }, seller);

    logNotify(`NOTIFIED: Seller ${seller.id} about ${type} for product ${product.id}`);
}

/**
 * Notify user about their National ID / Account verification status
 * Called by adminVerificationController after approve/reject
 */
async function notifyUserIdStatusUpdate(user, action, rejectionReason = null) {
    if (!user) return;

    const isApproved = action === 'approve';

    const title = isApproved
        ? '✅ Account Verified'
        : '❌ Verification Rejected';

    const defaultTemplate = isApproved
        ? `Hello {name},\n\nGreat news! Your identity has been verified and your Comrades360account is now fully activated.\n\nYou can now access all features including applying for seller, delivery, or service provider roles.\n\nWelcome to the verified community!\n\n— Comrades360 Team`
        : `Hello {name},\n\nWe regret to inform you that your identity verification was not successful.\n\nReason: {rejectionReason}\n\nPlease log in and re-upload a clear, valid National ID document to try again.\n\nIf you believe this is an error, contact our support team.\n\n— Comrades360 Team`;

    const templateKey = isApproved ? 'idVerificationApproved' : 'idVerificationRejected';

    await sendCustomerNotificationAcrossChannels(templateKey, {
        name: user.name || 'Customer',
        rejectionReason: rejectionReason || 'Document could not be verified.',
        title,
        type: isApproved ? 'success' : 'alert',
        defaultTemplate
    }, user);
}


/**
 * Send a thank you message to customer after delivery
 */
async function notifyCustomerOrderThankYou(order, type = 'all') {
    const name = order.User?.name || order.user?.name || order.customerName || 'Customer';
    const orderNumber = order.orderNumber;
    const reviewUrl = `${siteUrl}/customer/orders?orderNumber=${encodeURIComponent(orderNumber)}&review=1`;

    let suffix = '';
    if (type === 'fastfood') suffix = ' Hope you enjoyed your meal! 🍔';
    if (type === 'product') suffix = ' We hope you love your new purchase! 🛍️';

    const defaultTemplate = `Hello {name}, thank you for shopping with Comrades360! 🌟\n\nYour order #{orderNumber} has been delivered.${suffix}\n\n⭐ Rate & review your items:\n{reviewUrl}\n\nWe value your support and look forward to serving you again soon!`;

    await sendCustomerNotificationAcrossChannels('orderThankYou', {
        name,
        orderNumber,
        suffix,
        reviewUrl,
        title: 'Thank You for Your Order! 🌟',
        type: 'success',
        defaultTemplate,
        phone: order.customerPhone || order.user?.phone || order.User?.phone,
        email: order.customerEmail || order.user?.email || order.User?.email
    }, {
        id: order.userId,
        name,
        phone: order.customerPhone || order.user?.phone || order.User?.phone,
        email: order.customerEmail || order.user?.email || order.User?.email
    }, order);
}

/**
 * Notify seller that they have received a new order
 */
async function notifySellerOrderPlaced(order, seller, sellerAmount, itemsList) {
    if (!seller || !order) return;

    const numericAmount = Number(String(sellerAmount ?? '0').replace(/,/g, ''));
    const formattedAmount = Number.isFinite(numericAmount) ? numericAmount.toLocaleString() : String(sellerAmount || '0');
    const orderNumber = order.orderNumber;

    const defaultTemplate = `🛍️ New Order Received!\n\nHello {name}, you have a new order #{orderNumber}.\n\nItems:\n{itemsList}\nTotal Earning: KES {amount}\n\nPlease log in to your dashboard to confirm and prepare the items:\n{dashboardUrl}\n\nThank you for selling with Comrades360!`;

    await sendCustomerNotificationAcrossChannels('sellerOrderPlaced', {
        name: seller.businessName || seller.name || 'Seller',
        orderNumber,
        itemsList,
        amount: formattedAmount,
        dashboardUrl: `${siteUrl}/dashboard-login?redirect=/seller/orders`,
        title: 'New Order Received! 🛍️',
        type: 'success',
        defaultTemplate
    }, seller, null);
}

/**
 * Notify seller that an order has been edited
 */
async function notifySellerOrderEdited(order, seller, itemsList) {
    if (!seller || !order) return;

    const orderNumber = order.orderNumber;

    const defaultTemplate = `⚠️ Order Updated!\n\nHello {name}, order #{orderNumber} has been updated by an admin or marketer.\n\nPlease check the updated items or details in your dashboard.\n\nItems: {itemsList}\n\nDashboard: {dashboardUrl}`;

    await sendCustomerNotificationAcrossChannels('sellerOrderEdited', {
        name: seller.businessName || seller.name || 'Seller',
        orderNumber,
        itemsList,
        dashboardUrl: `${siteUrl}/dashboard-login?redirect=/seller/orders`,
        title: 'Order Updated ⚠️',
        type: 'warning',
        defaultTemplate
    }, seller, null);
}

/**
 * Notify customer that their order is ready for collection
 */
async function notifyCustomerReadyForCollection(order, agent) {
    const { Order, OrderItem, Product, FastFood, Service, User } = require('../database/models.registry');
    let fullOrder = order;
    let itemsList = 'N/A';

    if (order && order.id) {
        try {
            const found = await Order.findByPk(order.id, {
                include: [
                    {
                        model: OrderItem,
                        as: 'OrderItems',
                        include: [
                            { model: Product, as: 'Product', attributes: ['name'] },
                            { model: FastFood, as: 'FastFood', attributes: ['name'] },
                            { model: Service, as: 'Service', attributes: ['title'] }
                        ]
                    },
                    { model: User, as: 'user', attributes: ['phone', 'name'] }
                ]
            });
            if (found) fullOrder = found;
        } catch (e) {
            console.error('Failed to fetch full order for collection notification', e);
        }
    }

    if (fullOrder && fullOrder.OrderItems && fullOrder.OrderItems.length > 0) {
        itemsList = fullOrder.OrderItems.map(i => {
            const name = i.Product?.name || i.FastFood?.name || i.Service?.title || i.name || 'Item';
            return `• ${name} x${i.quantity || 1}`;
        }).join('\n');
    }

    const defaultTemplate = `Hello {name}, your order #{orderNumber} is ready for collection! 📦\n\nItems:\n{itemsList}\n\nPlease pick it up outside {deliveryAddress}.\n\nDelivery Agent Details:\nName: {agentName}\nContact: {agentPhone}`;

    await sendCustomerNotificationAcrossChannels('orderReadyCollection', {
        name: fullOrder.User?.name || fullOrder.user?.name || fullOrder.customerName || 'Customer',
        orderNumber: fullOrder.orderNumber,
        itemsList,
        deliveryAddress: fullOrder.deliveryAddress || fullOrder.marketingDeliveryAddress || 'your delivery address',
        agentName: agent.name,
        agentPhone: agent.phone || 'N/A',
        title: 'Order Ready for Collection 📦',
        type: 'success',
        defaultTemplate,
        phone: fullOrder.customerPhone || fullOrder.user?.phone,
        email: fullOrder.customerEmail || fullOrder.user?.email
    }, { id: fullOrder.userId, name: fullOrder.customerName || fullOrder.user?.name, phone: fullOrder.customerPhone || fullOrder.user?.phone, email: fullOrder.customerEmail || fullOrder.user?.email }, fullOrder);
}

// ─────────────────────────────────────────────────────────────────────────────
// WALLET NOTIFICATIONS — Deposits & Withdrawals
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Notify customer that their deposit request was received (pending verification).
 */
async function notifyDepositRequested(userId, amount, paymentMethod, paymentReference) {
    const user = await User.findByPk(userId, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const methodLabel = (paymentMethod || 'M-Pesa').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const refLine = paymentReference ? `\nReference: ${paymentReference}` : '';
    const walletUrl = `${getFrontendUrl()}/dashboard/wallet`;

    const defaultTemplate =
        `Hello {name}, your deposit request of KES {amount} via {method} has been received. ✅\n\n` +
        `{refLine}` +
        `Our team will verify and credit your wallet shortly.\n\n` +
        `💼 View your wallet: {walletUrl}`;

    await sendCustomerNotificationAcrossChannels('walletDepositRequested', {
        name: user.name || 'Customer',
        amount: fmtAmount,
        method: methodLabel,
        refLine: refLine ? refLine.trim() + '\n' : '',
        walletUrl,
        title: '📥 Deposit Request Received',
        type: 'info',
        defaultTemplate
    }, user);
}

/**
 * Notify customer that their deposit has been confirmed and balance credited.
 */
async function notifyDepositConfirmed(userId, creditedAmount, wasAdjusted, originalAmount) {
    const user = await User.findByPk(userId, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtCredited = Number(creditedAmount).toLocaleString('en-KE');
    const walletUrl = `${getFrontendUrl()}/dashboard/wallet`;
    const adjustNote = wasAdjusted
        ? `\n⚠️ Note: Your deposit was adjusted from KES ${Number(originalAmount).toLocaleString('en-KE')} to KES ${fmtCredited} based on the verified payment amount.`
        : '';

    const defaultTemplate =
        `Hello {name}, great news! 🎉\n\n` +
        `Your deposit of KES {amount} has been verified and credited to your wallet.\n` +
        `{adjustNote}\n` +
        `💼 View your wallet balance: {walletUrl}`;

    await sendCustomerNotificationAcrossChannels('walletDepositConfirmed', {
        name: user.name || 'Customer',
        amount: fmtCredited,
        adjustNote,
        walletUrl,
        title: '✅ Deposit Confirmed',
        type: 'success',
        defaultTemplate
    }, user);
}

/**
 * Notify customer that their deposit request was rejected.
 */
async function notifyDepositRejected(userId, amount, reason) {
    const user = await User.findByPk(userId, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const reasonLine = reason ? `Reason: ${reason}` : 'Please contact support for details.';
    const supportUrl = `${getFrontendUrl()}/dashboard/support`;

    const defaultTemplate =
        `Hello {name}, unfortunately your deposit request of KES {amount} has been rejected. ❌\n\n` +
        `{reasonLine}\n\n` +
        `If you believe this is an error, please contact our support team.\n` +
        `🛟 Support: {supportUrl}`;

    await sendCustomerNotificationAcrossChannels('walletDepositRejected', {
        name: user.name || 'Customer',
        amount: fmtAmount,
        reasonLine,
        supportUrl,
        title: '❌ Deposit Request Rejected',
        type: 'error',
        defaultTemplate
    }, user);
}

/**
 * Notify customer that their withdrawal request was received.
 */
async function notifyWithdrawalRequested(userId, amount, fee, netAmount, paymentMethod) {
    const user = await User.findByPk(userId, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const fmtNet = Number(netAmount).toLocaleString('en-KE');
    const methodLabel = paymentMethod === 'bank' ? 'Bank Transfer' : 'M-Pesa';
    const feeLine = Number(fee) > 0
        ? `Processing fee: KES ${Number(fee).toLocaleString('en-KE')}\nNet payout: KES ${fmtNet}`
        : `No processing fee — net payout: KES ${fmtNet}`;
    const walletUrl = `${getFrontendUrl()}/dashboard/wallet`;

    const defaultTemplate =
        `Hello {name}, your {method} withdrawal request for KES {amount} has been received. 📤\n\n` +
        `{feeLine}\n\n` +
        `We'll process this shortly. You'll be notified once the transfer is complete.\n\n` +
        `💼 View your wallet: {walletUrl}`;

    await sendCustomerNotificationAcrossChannels('walletWithdrawalRequested', {
        name: user.name || 'Customer',
        amount: fmtAmount,
        method: methodLabel,
        feeLine,
        walletUrl,
        title: '📤 Withdrawal Request Submitted',
        type: 'info',
        defaultTemplate
    }, user);
}

/**
 * Notify customer that their withdrawal has been approved and payment sent.
 */
async function notifyWithdrawalApproved(userId, amount, fee, confirmationReference) {
    const user = await User.findByPk(userId, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const netAmount = Math.max(0, Number(amount) - Number(fee || 0));
    const fmtNet = netAmount.toLocaleString('en-KE');
    const refLine = confirmationReference ? `\nPayment reference: ${confirmationReference}` : '';

    const defaultTemplate =
        `Hello {name}, your withdrawal of KES {amount} has been approved and processed! ✅\n\n` +
        `Net amount sent to your account: KES {netAmount}\n` +
        `{refLine}\n` +
        `Please allow a few minutes for the funds to reflect in your account.`;

    await sendCustomerNotificationAcrossChannels('walletWithdrawalApproved', {
        name: user.name || 'Customer',
        amount: fmtAmount,
        netAmount: fmtNet,
        refLine: refLine ? refLine.trim() : '',
        title: '✅ Withdrawal Approved',
        type: 'success',
        defaultTemplate
    }, user);
}

/**
 * Notify customer that their withdrawal was rejected and amount refunded.
 */
async function notifyWithdrawalRejected(userId, amount, reason) {
    const user = await User.findByPk(userId, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const reasonLine = reason ? `Reason: ${reason}` : 'Please contact support for details.';
    const walletUrl = `${getFrontendUrl()}/dashboard/wallet`;

    const defaultTemplate =
        `Hello {name}, your withdrawal request of KES {amount} has been rejected and the amount has been refunded to your wallet. ❌\n\n` +
        `{reasonLine}\n\n` +
        `💼 Your wallet has been restored. Check your balance here: {walletUrl}`;

    await sendCustomerNotificationAcrossChannels('walletWithdrawalRejected', {
        name: user.name || 'Customer',
        amount: fmtAmount,
        reasonLine,
        walletUrl,
        title: '❌ Withdrawal Rejected — Refunded',
        type: 'error',
        defaultTemplate
    }, user);
}

/**
 * Notify sender when they send money to another customer's Main Wallet (0 fee).
 */
async function notifyP2PSent(senderUser, recipientUser, amount, newBalance, txRef, note = '') {
    const user = senderUser?.id ? senderUser : await User.findByPk(senderUser, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const fmtBalance = Number(newBalance || 0).toLocaleString('en-KE');
    const recipientName = recipientUser?.name || 'Customer';
    const walletUrl = `${getFrontendUrl()}/customer/wallet`;
    const noteLine = note ? `\nNote: ${note}` : '';

    const defaultTemplate =
        `Hello {name}, you sent KES {amount} to {recipientName} (0 fee · Ref: {reference}). 💸\n` +
        `{noteLine}\n` +
        `New Main Wallet balance: KES {newBalance}\n` +
        `💼 View your wallet: {walletUrl}`;

    await sendCustomerNotificationAcrossChannels('walletP2PSent', {
        name: user.name || 'Customer',
        recipientName,
        amount: fmtAmount,
        newBalance: fmtBalance,
        reference: txRef || 'N/A',
        noteLine: noteLine.trim(),
        walletUrl,
        title: '💸 Money Sent',
        type: 'info',
        defaultTemplate
    }, user);
}

/**
 * Notify recipient when they receive money from another customer into their Main Wallet.
 */
async function notifyP2PReceived(recipientUser, senderUser, amount, newBalance, txRef, note = '') {
    const user = recipientUser?.id ? recipientUser : await User.findByPk(recipientUser, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const fmtBalance = Number(newBalance || 0).toLocaleString('en-KE');
    const senderName = senderUser?.name || 'Customer';
    const walletUrl = `${getFrontendUrl()}/customer/wallet`;
    const noteLine = note ? `\nMessage: "${note}"` : '';

    const defaultTemplate =
        `Hello {name}, you received KES {amount} from {senderName} into your Main Wallet! 💰\n` +
        `{noteLine}\n` +
        `Reference: {reference}\n` +
        `New Main Wallet balance: KES {newBalance}\n` +
        `💼 View your wallet: {walletUrl}`;

    await sendCustomerNotificationAcrossChannels('walletP2PReceived', {
        name: user.name || 'Customer',
        senderName,
        amount: fmtAmount,
        newBalance: fmtBalance,
        reference: txRef || 'N/A',
        noteLine: noteLine.trim(),
        walletUrl,
        title: '💰 Money Received',
        type: 'success',
        defaultTemplate
    }, user);
}

/**
 * Notify user when cleared role-based earnings are transferred into their Main Wallet.
 */
async function notifyEarningsTransferred(userId, sourceRole, amount, newBalance) {
    const user = await User.findByPk(userId, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const fmtBalance = Number(newBalance || 0).toLocaleString('en-KE');
    const roleLabel = String(sourceRole || 'role').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const walletUrl = `${getFrontendUrl()}/customer/wallet`;

    const defaultTemplate =
        `Hello {name}, KES {amount} from your {roleLabel} earnings has been transferred to your Main Wallet (0 fee). 🔄\n\n` +
        `New Main Wallet balance: KES {newBalance}\n` +
        `💼 View your wallet: {walletUrl}`;

    await sendCustomerNotificationAcrossChannels('walletEarningsTransferred', {
        name: user.name || 'Customer',
        roleLabel,
        amount: fmtAmount,
        newBalance: fmtBalance,
        walletUrl,
        title: '🔄 Role Wallet Transfer Completed',
        type: 'success',
        defaultTemplate
    }, user);
}

/**
 * Notify customer when an admin credits or debits their Main Wallet.
 */
async function notifyWalletAdjusted(userId, adjustType, amount, walletCode, reason, newBalance) {
    const user = await User.findByPk(userId, { attributes: ['id', 'name', 'phone', 'email'] });
    if (!user) return;

    const fmtAmount = Number(amount).toLocaleString('en-KE');
    const fmtBalance = Number(newBalance || 0).toLocaleString('en-KE');
    const isCredit = adjustType === 'credit';
    const walletUrl = `${getFrontendUrl()}/customer/wallet`;

    const defaultTemplate = isCredit
        ? `Hello {name}, KES {amount} has been credited to your Main Wallet ({walletId}). 💰\n\nReason: {reason}\nNew balance: KES {newBalance}\n💼 View your wallet: {walletUrl}`
        : `Hello {name}, KES {amount} has been debited from your Main Wallet ({walletId}). ⚠️\n\nReason: {reason}\nNew balance: KES {newBalance}\n💼 View your wallet: {walletUrl}`;

    await sendCustomerNotificationAcrossChannels('walletAdminAdjusted', {
        name: user.name || 'Customer',
        amount: fmtAmount,
        walletId: walletCode || 'N/A',
        reason: reason || 'Admin adjustment',
        newBalance: fmtBalance,
        walletUrl,
        title: isCredit ? '💰 Wallet Credited by Admin' : '⚠️ Wallet Debited by Admin',
        type: isCredit ? 'success' : 'warning',
        defaultTemplate
    }, user);
}

/**
 * Notify all admins and finance managers about a wallet event (deposit, withdrawal, send money, transfer).
 * Uses in-app + live Socket.IO notification:new for dashboard monitoring.
 */
async function notifyAdminsWalletEvent(title, message, type = 'warning') {
    try {
        const allUsers = await User.findAll({
            attributes: ['id', 'role', 'roles'],
            raw: true
        });
        const targetRoles = new Set(['admin', 'super_admin', 'superadmin', 'finance_manager']);
        const adminIds = allUsers
            .filter(u => {
                if (targetRoles.has(String(u.role || '').toLowerCase())) return true;
                let arr = [];
                if (Array.isArray(u.roles)) arr = u.roles;
                else if (typeof u.roles === 'string') {
                    try { const p = JSON.parse(u.roles); if (Array.isArray(p)) arr = p; } catch { arr = []; }
                }
                return arr.some(r => targetRoles.has(String(r || '').toLowerCase()));
            })
            .map(u => u.id);

        await Promise.all(adminIds.map(adminId =>
            createNotification(adminId, title, message, type).catch(() => { })
        ));
    } catch (err) {
        logNotify(`ADMIN_WALLET_NOTIFY_FAIL: ${err.message}`);
    }
}

/**
 * Resolve applicant name, email, phone, and role context for a RoleApplication.
 * Prioritizes the contact details explicitly provided during the application,
 * then guest fields, then the linked user account.
 */
function resolveRoleApplicationContact(application, user = null, jobOpening = null) {
    const cleanEmail = (val) => {
        if (!val) return null;
        const s = String(val).trim();
        if (!s || s.startsWith('noemail_') || s.includes('@placeholder.local') || s.includes('@comrades360.placeholder')) {
            return null;
        }
        return s;
    };
    const cleanPhone = (val) => {
        if (!val) return null;
        const s = String(val).trim();
        if (!s || s.startsWith('nophone_') || s.startsWith('placeholder-')) {
            return null;
        }
        return s;
    };

    const name = application?.fullName || application?.guestName || user?.name || 'Applicant';
    const email = cleanEmail(application?.emailAddress) || cleanEmail(application?.guestEmail) || cleanEmail(user?.email);
    const phone = cleanPhone(application?.phoneNumber) || cleanPhone(application?.guestPhone) || cleanPhone(user?.phone);

    const rawRole = application?.appliedRole || jobOpening?.role || 'role';
    const roleName = String(rawRole)
        .replace(/_/g, ' ')
        .trim()
        .replace(/\b\w/g, c => c.toUpperCase());

    const jobTitle = jobOpening?.title || application?.jobOpening?.title || '';
    const jobContext = jobTitle ? ` (${jobTitle})` : '';

    return { name, email, phone, roleName, jobTitle, jobContext };
}

/**
 * Notify applicant (registered or guest) when their role application is submitted
 */
async function notifyRoleApplicationSubmitted(application, user = null, jobOpening = null) {
    if (!application) return;
    const { name, email, phone, roleName, jobTitle, jobContext } = resolveRoleApplicationContact(application, user, jobOpening);

    const defaultTemplate = `Hello {name},\n\nThank you for applying for the {role} role{jobContext} on Comrades360! 📋\n\nWe have received your application (Ref: #{applicationId}) and our team is reviewing your details.\n\nYou will be notified via Email, SMS, and WhatsApp once a decision has been made.\n\n— Comrades360 Team`;

    await sendCustomerNotificationAcrossChannels(
        'roleApplicationSubmitted',
        {
            name,
            role: roleName,
            jobTitle,
            jobContext,
            applicationId: application.id,
            email: email || 'N/A',
            phone: phone || 'N/A',
            orderNumber: `APP-${application.id}`,
            title: `Role Application Received - ${roleName}`,
            type: 'info',
            defaultTemplate
        },
        {
            id: application.userId || null,
            name,
            phone,
            email
        },
        {
            orderNumber: `APP-${application.id}`,
            userId: application.userId || null,
            customerPhone: phone,
            customerEmail: email
        }
    );
}

/**
 * Notify applicant (registered or guest) when admin approves or rejects their role application
 */
async function notifyRoleApplicationStatusUpdate(application, user = null, status, adminNotes = '', jobOpening = null, loginCredentials = null) {
    if (!application) return;
    if (!['approved', 'rejected', 'pending'].includes(status)) return;

    const { name, email, phone, roleName, jobTitle, jobContext } = resolveRoleApplicationContact(application, user, jobOpening);
    const trimmedNotes = adminNotes ? String(adminNotes).trim() : '';
    const loginUrl = `${siteUrl}/login`;

    let templateKey;
    let title;
    let type;
    let notesSection;
    let defaultTemplate;
    let loginDetailsSection = '';
    let loginDetailsBlock = '';

    if (status === 'approved' && loginCredentials?.isNewAccount) {
        const accountLines = [
            `Your Comrades360 account has been created with the ${roleName} role.`,
            `Login URL: ${loginUrl}`
        ];
        if (loginCredentials.email) {
            accountLines.push(`Email: ${loginCredentials.email}`);
        }
        if (loginCredentials.phone) {
            accountLines.push(`Phone: ${loginCredentials.phone}`);
        }
        if (!loginCredentials.email && !loginCredentials.phone && loginCredentials.loginIdentifier) {
            accountLines.push(`Email/Phone: ${loginCredentials.loginIdentifier}`);
        }
        accountLines.push(`Temporary Password: ${loginCredentials.tempPassword}`);
        accountLines.push(`Please log in and change your password immediately.`);
        loginDetailsSection = accountLines.join('\n');
        loginDetailsBlock = loginDetailsSection;
    }

    let nextSteps;
    if (status === 'approved' && loginCredentials?.isNewAccount) {
        nextSteps = loginDetailsSection;
    } else if (status === 'approved' && loginCredentials?.linkedExistingAccount) {
        const idHint = loginCredentials.loginIdentifier ? ` (${loginCredentials.loginIdentifier})` : '';
        nextSteps = `Your ${roleName} role has been added to your existing Comrades360 account${idHint}. Sign in at ${loginUrl} with your existing password to access your dashboard.`;
    } else {
        nextSteps = application.userId
            ? `Your ${roleName} role is now active on your account. Sign in at ${loginUrl} to access your dashboard.`
            : `Sign in or complete your onboarding at ${loginUrl}${email ? ` using ${email}` : ''}.`;
    }

    if (status === 'approved') {
        templateKey = 'roleApplicationApproved';
        title = `🎉 Role Application Approved - ${roleName}`;
        type = 'success';
        notesSection = trimmedNotes ? `Admin Notes: ${trimmedNotes}\n\n` : '';
        defaultTemplate = `Hello {name},\n\nCongratulations! 🎉 Your application for the {role} role{jobContext} (Ref: #{applicationId}) has been APPROVED!\n\n{notesSection}{nextSteps}\n\nWelcome to the Comrades360 team!\n\n— Comrades360 Team`;
    } else if (status === 'rejected') {
        templateKey = 'roleApplicationRejected';
        title = `Role Application Update - ${roleName}`;
        type = 'alert';
        notesSection = trimmedNotes ? `Reason / Feedback: ${trimmedNotes}\n\n` : '';
        defaultTemplate = `Hello {name},\n\nThank you for applying for the {role} role{jobContext} on Comrades360 (Ref: #{applicationId}).\n\nAfter careful review, we regret to inform you that your application was not approved at this time.\n\n{notesSection}If you have any questions or would like to apply again in the future, please contact our support team.\n\n— Comrades360 Team`;
    } else {
        templateKey = 'roleApplicationInfoRequested';
        title = `Action Required: Role Application - ${roleName}`;
        type = 'warning';
        notesSection = trimmedNotes ? `Details Needed: ${trimmedNotes}\n\n` : '';
        defaultTemplate = `Hello {name},\n\nWe reviewed your application for the {role} role{jobContext} (Ref: #{applicationId}) and need some additional information:\n\n{notesSection}Please contact our support team or update your application.\n\n— Comrades360 Team`;
    }

    await sendCustomerNotificationAcrossChannels(
        templateKey,
        {
            name,
            role: roleName,
            jobTitle,
            jobContext,
            applicationId: application.id,
            status,
            adminNotes: trimmedNotes || 'None provided',
            reason: trimmedNotes || 'Not approved after review',
            notesSection,
            nextSteps,
            loginDetailsSection,
            loginDetailsBlock,
            loginIdentifier: loginCredentials?.loginIdentifier || email || phone || '',
            tempPassword: loginCredentials?.tempPassword || '',
            loginUrl,
            siteUrl,
            email: email || 'N/A',
            phone: phone || 'N/A',
            orderNumber: `APP-${application.id}`,
            title,
            type,
            defaultTemplate
        },
        {
            id: application.userId || null,
            name,
            phone,
            email
        },
        {
            orderNumber: `APP-${application.id}`,
            userId: application.userId || null,
            customerPhone: phone,
            customerEmail: email
        }
    );
}

module.exports = {
    createNotification,
    notifyDeliveryAgentAssignment,
    notifyAdminTaskRejection,
    notifyCustomerDeliveryUpdate,
    notifyCustomerOutForDelivery,
    notifyCustomerReadyForPickupStation,
    notifyCustomerOrderPlaced,
    notifyCustomerSellerConfirmed,
    notifyCustomerOrderCancelled,
    notifyCustomerMarketerCreated,
    notifyCustomerGoogleSignup,
    notifyMarketerOrderPlaced,
    notifySellerStockEvent,
    notifyUserIdStatusUpdate,
    notifyCustomerOrderThankYou,
    notifySellerOrderPlaced,
    notifyCustomerOrderCollected,
    notifySellerOrderEdited,
    notifyCustomerReadyForCollection,
    // Role application notifications
    notifyRoleApplicationSubmitted,
    notifyRoleApplicationStatusUpdate,
    // Wallet notifications
    notifyDepositRequested,
    notifyDepositConfirmed,
    notifyDepositRejected,
    notifyWithdrawalRequested,
    notifyWithdrawalApproved,
    notifyWithdrawalRejected,
    notifyP2PSent,
    notifyP2PReceived,
    notifyEarningsTransferred,
    notifyWalletAdjusted,
    notifyAdminsWalletEvent,
    logNotify,
    sendCustomerNotificationAcrossChannels,
    resolveCodMobileMoneyDetails
};
