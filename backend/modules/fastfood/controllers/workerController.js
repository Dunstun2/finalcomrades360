const { FastFoodWorker, FastFood, User, Order, OrderItem, sequelize } = require('../../../database/models.registry');
const { Op } = require('sequelize');
const { v4: uuidv4 } = require('uuid');
const { createNotification, sendCustomerNotificationAcrossChannels } = require('../../../utils/notificationHelpers');
const { sendMessage } = require('../../../utils/messageService');
const { sendEmail } = require('../../../utils/mailer');
const { normalizeKenyanPhone, getKenyanPhoneVariants } = require('../../../middleware/validators');
const { generateUniqueReferralCode } = require('../../../utils/referralUtils');

// Helper to check for admin/superadmin privileges
const checkPrivilege = (user) => {
    const userRole = String(user?.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const userRoles = Array.isArray(user?.roles) ? user.roles.map(r => String(r).toLowerCase().replace(/[^a-z0-9]/g, '')) : [userRole];
    return userRole === 'admin' || userRole === 'superadmin' || userRole === 'super_admin' ||
        userRoles.includes('admin') || userRoles.includes('superadmin') || userRoles.includes('super_admin');
};

/**
 * Create a new fastfood worker
 * POST /api/fastfood/workers
 */
exports.createWorker = async (req, res) => {
    const transaction = await sequelize.transaction();

    try {
        const { fastFoodId, userId, name, phone, email, notificationChannels, permissions } = req.body;
        const sellerId = req.user.id;
        const isPrivileged = checkPrivilege(req.user);

        // Validate seller owns the fastfood (admin override allows managing all fastfoods)
        const fastFood = await FastFood.findOne({
            where: isPrivileged ? { id: fastFoodId } : { id: fastFoodId, vendor: sellerId }
        });

        if (!fastFood) {
            await transaction.rollback();
            return res.status(404).json({
                success: false,
                message: 'FastFood item not found or you do not have permission'
            });
        }

        let workerUser;
        let workerName = name;
        let workerPhone = phone;
        let workerEmail = email;
        let isNewUserCreated = false; // Track if we created a brand-new account

        // NEW: Check if userId is provided (existing user assignment)
        if (userId) {
            workerUser = await User.findByPk(userId);

            if (!workerUser) {
                await transaction.rollback();
                return res.status(404).json({
                    success: false,
                    message: 'Selected user not found'
                });
            }

            // Use user's actual data
            workerName = workerUser.name || workerUser.username || name;
            const validUserPhone = workerUser.phone && !workerUser.phone.startsWith('nophone_') ? workerUser.phone : null;
            const normalizedInputPhone = phone ? (normalizeKenyanPhone(phone) || phone.trim()) : null;
            workerPhone = normalizedInputPhone || validUserPhone || workerUser.phone || '';
            workerEmail = workerUser.email || email;

            // If a valid phone was provided and user didn't have one, safely persist it
            if (normalizedInputPhone && (!workerUser.phone || workerUser.phone.startsWith('nophone_'))) {
                try {
                    const phoneVariants = getKenyanPhoneVariants(normalizedInputPhone);
                    const phoneExists = await User.findOne({
                        where: {
                            phone: { [Op.in]: phoneVariants.length > 0 ? phoneVariants : [normalizedInputPhone] },
                            id: { [Op.ne]: workerUser.id }
                        }
                    });
                    if (!phoneExists) {
                        await workerUser.update({ phone: normalizedInputPhone, phoneVerified: true }, { transaction });
                    }
                } catch (e) {
                    console.warn('[createWorker] Could not update user phone:', e.message);
                }
            }

            // Ensure workerUser has 'fastfood_worker' in roles array
            let currentRoles = Array.isArray(workerUser.roles) ? [...workerUser.roles] : [];
            if (!currentRoles.includes('fastfood_worker')) {
                currentRoles.push('fastfood_worker');
                await workerUser.update({ roles: currentRoles }, { transaction });
            }

            // Check if this user is already assigned to this fastfood
            const existingAssignment = await FastFoodWorker.findOne({
                where: { userId: workerUser.id, fastFoodId }
            });

            if (existingAssignment) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'This user is already assigned to this fastfood item'
                });
            }

        } else {
            // Original logic: Create new worker by phone
            if (!phone) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Phone number is required when not selecting existing user'
                });
            }

            const normalizedWorkerPhone = normalizeKenyanPhone(phone) || String(phone).trim();
            const phoneVariants = getKenyanPhoneVariants(phone);
            workerPhone = normalizedWorkerPhone;

            // Check if worker already exists for this fastfood by phone variants
            const existingWorker = await FastFoodWorker.findOne({
                where: {
                    phone: { [Op.in]: phoneVariants.length > 0 ? phoneVariants : [normalizedWorkerPhone] },
                    fastFoodId
                }
            });

            if (existingWorker) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Worker with this phone number already assigned to this fastfood'
                });
            }

            // Create or find user account for worker (match all Kenyan phone variants or email)
            workerUser = await User.findOne({
                where: {
                    phone: { [Op.in]: phoneVariants.length > 0 ? phoneVariants : [normalizedWorkerPhone] }
                }
            });

            if (!workerUser && workerEmail) {
                workerUser = await User.findOne({
                    where: { email: String(workerEmail).trim().toLowerCase() }
                });
                if (workerUser && (!workerUser.phone || workerUser.phone.startsWith('nophone_'))) {
                    await workerUser.update({ phone: normalizedWorkerPhone, phoneVerified: true }, { transaction });
                }
            }

            if (!workerUser) {
                // Create new user account for worker satisfying User NOT NULL constraints
                const publicId = uuidv4();
                const cleanEmail = workerEmail ? String(workerEmail).trim().toLowerCase() : null;
                const emailValue = cleanEmail || `noemail_${publicId}@placeholder.local`;
                const referralCode = await generateUniqueReferralCode();
                const cleanDigits = normalizedWorkerPhone.replace(/\D/g, '');
                const defaultPassword = cleanDigits.slice(-6) || normalizedWorkerPhone.substring(Math.max(0, normalizedWorkerPhone.length - 6));

                workerUser = await User.create({
                    name: workerName || `Worker ${defaultPassword}`,
                    phone: normalizedWorkerPhone,
                    email: emailValue,
                    publicId,
                    referralCode,
                    role: 'customer',
                    roles: ['customer', 'fastfood_worker'], // Multi-role: worker can also be a customer
                    isVerified: true,
                    phoneVerified: true,
                    emailVerified: Boolean(cleanEmail),
                    password: require('bcryptjs').hashSync(defaultPassword, 10) // Use last 6 digits as default password
                }, { transaction });
                isNewUserCreated = true; // Flag to send credentials after commit
            } else {
                // Existing user found - ensure they have fastfood_worker role
                let currentRoles = Array.isArray(workerUser.roles) ? [...workerUser.roles] : [];
                if (!currentRoles.includes('fastfood_worker')) {
                    currentRoles.push('fastfood_worker');
                    await workerUser.update({ roles: currentRoles }, { transaction });
                }
            }
        }

        // Create worker assignment (assign to food's actual vendor if admin)
        const targetSellerId = (isPrivileged && fastFood.vendor) ? fastFood.vendor : sellerId;

        const worker = await FastFoodWorker.create({
            userId: workerUser.id,
            sellerId: targetSellerId,
            fastFoodId,
            name: workerName,
            phone: workerPhone,
            email: workerEmail || null,
            notificationChannels: notificationChannels || (() => {
                // Auto-configure channels: use email when no phone is available
                const hasPhone = workerPhone && !workerPhone.startsWith('nophone_') && workerPhone !== '';
                const hasEmail = !!(workerEmail && !workerEmail.startsWith('noemail_'));
                return {
                    whatsapp: hasPhone,
                    sms: hasPhone,
                    email: !hasPhone && hasEmail, // default email=true only when no phone
                    inApp: true
                };
            })(),
            permissions: permissions || {
                viewOrders: true,
                acceptOrders: true,
                markReady: true,
                markPacked: true,
                toggleAvailability: true
            },
            isActive: true
        }, { transaction });

        await transaction.commit();

        // ── Send credentials to newly-created worker accounts ──────────────────
        if (isNewUserCreated && workerPhone && !workerPhone.startsWith('nophone_')) {
            const initialPassword = workerPhone.substring(workerPhone.length - 6);
            const loginUrl = `${process.env.FRONTEND_URL || 'http://localhost:4500'}/login`;
            const credMsg =
                `🍕 Welcome to the Kitchen Team!\n` +
                `You've been added as a worker for *${fastFood.name}*.\n\n` +
                `📱 Login: ${loginUrl}\n` +
                `👤 Phone: ${workerPhone}\n` +
                `🔑 Password: ${initialPassword}\n\n` +
                `Please change your password after first login.`;

            // Send via WhatsApp/SMS
            sendMessage(workerPhone, credMsg, 'whatsapp')
                .catch(() => sendMessage(workerPhone, credMsg, 'sms')
                    .catch(e => console.warn('[WorkerCredentials] Phone send failed:', e.message)));

            // Also send via email if provided
            if (workerEmail && !workerEmail.startsWith('noemail_')) {
                sendEmail(
                    workerEmail,
                    `Your Kitchen Worker Account – ${fastFood.name}`,
                    credMsg
                ).catch(e => console.warn('[WorkerCredentials] Email send failed:', e.message));
            }

            console.log(`[WorkerCredentials] Credentials sent to new worker ${workerName} (${workerPhone})`);
        }

        // Send welcome in-app notification to worker
        await createNotification(
            workerUser.id,
            'Welcome to FastFood Team! 🍕',
            `You've been assigned to manage ${fastFood.name}. Login to view your dashboard.`,
            'info'
        );

        // Load full worker data with associations
        const fullWorker = await FastFoodWorker.findByPk(worker.id, {
            include: [
                { model: User, as: 'user', attributes: ['id', 'name', 'phone', 'email'] },
                { model: FastFood, as: 'fastFood', attributes: ['id', 'name', 'mainImage'] }
            ]
        });

        res.status(201).json({
            success: true,
            message: 'Worker assigned successfully',
            data: fullWorker
        });

    } catch (error) {
        await transaction.rollback();
        console.error('Error creating worker:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create worker',
            error: error.message
        });
    }
};

/**
 * Get all workers for a seller's kitchen
 * GET /api/fastfood/workers
 */
exports.getSellerWorkers = async (req, res) => {
    try {
        const sellerId = req.user.id;
        const isPrivileged = checkPrivilege(req.user);

        const workers = await FastFoodWorker.findAll({
            where: isPrivileged ? {} : { sellerId },
            include: [
                { model: User, as: 'user', attributes: ['id', 'name', 'phone', 'email'] },
                { model: FastFood, as: 'fastFood', attributes: ['id', 'name', 'mainImage', 'preparationType'] }
            ],
            order: [['createdAt', 'DESC']]
        });

        res.json({
            success: true,
            data: workers
        });

    } catch (error) {
        console.error('Error fetching workers:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch workers',
            error: error.message
        });
    }
};

// Alias for admin all workers
exports.getAllWorkers = exports.getSellerWorkers;

/**
 * Get workers for specific fastfood
 * GET /api/fastfood/:fastFoodId/workers
 */
exports.getFastFoodWorkers = async (req, res) => {
    try {
        const { fastFoodId } = req.params;
        const sellerId = req.user.id;
        const isPrivileged = checkPrivilege(req.user);

        // Verify seller owns the fastfood (admin override allows viewing all)
        const fastFood = await FastFood.findOne({
            where: isPrivileged ? { id: fastFoodId } : { id: fastFoodId, vendor: sellerId }
        });

        if (!fastFood) {
            return res.status(404).json({
                success: false,
                message: 'FastFood item not found'
            });
        }

        const workers = await FastFoodWorker.findAll({
            where: isPrivileged ? { fastFoodId } : { fastFoodId, sellerId },
            include: [
                { model: User, as: 'user', attributes: ['id', 'name', 'phone', 'email'] }
            ],
            order: [['createdAt', 'DESC']]
        });

        res.json({
            success: true,
            data: workers
        });

    } catch (error) {
        console.error('Error fetching fastfood workers:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch workers',
            error: error.message
        });
    }
};

/**
 * Update worker details
 * PUT /api/fastfood/workers/:workerId
 */
exports.updateWorker = async (req, res) => {
    try {
        const { workerId } = req.params;
        const sellerId = req.user.id;
        const isPrivileged = checkPrivilege(req.user);
        const { name, phone, email, notificationChannels, permissions, isActive } = req.body;

        const worker = await FastFoodWorker.findOne({
            where: isPrivileged ? { id: workerId } : { id: workerId, sellerId }
        });

        if (!worker) {
            return res.status(404).json({
                success: false,
                message: 'Worker not found'
            });
        }

        // Update worker details (normalize phone if provided)
        const updatedPhone = phone ? (normalizeKenyanPhone(phone) || String(phone).trim()) : worker.phone;
        await worker.update({
            name: name || worker.name,
            phone: updatedPhone,
            email: email !== undefined ? email : worker.email,
            notificationChannels: notificationChannels || worker.notificationChannels,
            permissions: permissions || worker.permissions,
            isActive: isActive !== undefined ? isActive : worker.isActive
        });

        // Also sync phone to linked User if user still has a placeholder phone
        if (phone && worker.userId) {
            try {
                const linkedUser = await User.findByPk(worker.userId);
                if (linkedUser && (!linkedUser.phone || linkedUser.phone.startsWith('nophone_'))) {
                    const phoneVariants = getKenyanPhoneVariants(updatedPhone);
                    const conflict = await User.findOne({
                        where: {
                            phone: { [Op.in]: phoneVariants.length > 0 ? phoneVariants : [updatedPhone] },
                            id: { [Op.ne]: linkedUser.id }
                        }
                    });
                    if (!conflict) {
                        await linkedUser.update({ phone: updatedPhone, phoneVerified: true });
                    }
                }
            } catch (syncErr) {
                console.warn('[updateWorker] Could not sync phone to User:', syncErr.message);
            }
        }

        // Load updated worker with associations
        const updatedWorker = await FastFoodWorker.findByPk(workerId, {
            include: [
                { model: User, as: 'user', attributes: ['id', 'name', 'phone', 'email'] },
                { model: FastFood, as: 'fastFood', attributes: ['id', 'name', 'mainImage'] }
            ]
        });

        res.json({
            success: true,
            message: 'Worker updated successfully',
            data: updatedWorker
        });

    } catch (error) {
        console.error('Error updating worker:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update worker',
            error: error.message
        });
    }
};

/**
 * Delete/Remove worker
 * DELETE /api/fastfood/workers/:workerId
 */
exports.deleteWorker = async (req, res) => {
    try {
        const { workerId } = req.params;
        const sellerId = req.user.id;
        const isPrivileged = checkPrivilege(req.user);

        const worker = await FastFoodWorker.findOne({
            where: isPrivileged ? { id: workerId } : { id: workerId, sellerId }
        });

        if (!worker) {
            return res.status(404).json({
                success: false,
                message: 'Worker not found'
            });
        }

        const assignedUserId = worker.userId;
        await worker.destroy();

        // If the user has no remaining fastfood worker assignments, remove 'fastfood_worker' role
        if (assignedUserId) {
            try {
                const remaining = await FastFoodWorker.count({ where: { userId: assignedUserId } });
                if (remaining === 0) {
                    const u = await User.findByPk(assignedUserId);
                    if (u && Array.isArray(u.roles) && u.roles.includes('fastfood_worker')) {
                        const updatedRoles = u.roles.filter(r => r !== 'fastfood_worker');
                        await u.update({ roles: updatedRoles });
                    }
                }
            } catch (roleCleanErr) {
                console.warn('[deleteWorker] Could not clean user role:', roleCleanErr.message);
            }
        }

        res.json({
            success: true,
            message: 'Worker removed successfully'
        });

    } catch (error) {
        console.error('Error deleting worker:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete worker',
            error: error.message
        });
    }
};

/**
 * Worker Dashboard - Get assigned fastfoods
 * GET /api/fastfood/worker/dashboard
 */
exports.getWorkerDashboard = async (req, res) => {
    try {
        const userId = req.user.id;

        const assignments = await FastFoodWorker.findAll({
            where: { userId, isActive: true },
            include: [
                {
                    model: FastFood,
                    as: 'fastFood',
                    include: [
                        { model: User, as: 'vendorDetail', attributes: ['id', 'name', 'phone'] }
                    ]
                },
                { model: User, as: 'seller', attributes: ['id', 'name', 'phone', 'email'] }
            ]
        });

        res.json({
            success: true,
            data: assignments
        });

    } catch (error) {
        console.error('Error fetching worker dashboard:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch dashboard',
            error: error.message
        });
    }
};

/**
 * Worker - Get orders for assigned fastfoods
 * GET /api/fastfood/worker/orders
 */
exports.getWorkerOrders = async (req, res) => {
    try {
        const userId = req.user.id;
        const { status, fastFoodId } = req.query;

        // Get worker's assigned fastfoods
        const workerAssignments = await FastFoodWorker.findAll({
            where: { userId, isActive: true },
            attributes: ['fastFoodId']
        });

        const fastFoodIds = workerAssignments.map(w => w.fastFoodId);

        if (fastFoodIds.length === 0) {
            return res.json({
                success: true,
                data: []
            });
        }

        // Filter by specific fastfood if provided
        const targetFastFoodIds = fastFoodId ? [parseInt(fastFoodId)] : fastFoodIds;

        // Get orders containing these fastfoods
        const whereClause = {
            fastFoodId: { [Op.in]: targetFastFoodIds }
        };

        if (status) {
            whereClause.orderItemStatus = status;
        }

        const orderItems = await OrderItem.findAll({
            where: whereClause,
            include: [
                {
                    model: Order,
                    as: 'Order',
                    where: {
                        status: {
                            [Op.notIn]: ['cancelled', 'failed']
                        }
                    },
                    include: [
                        { model: User, as: 'user', attributes: ['id', 'name', 'phone', 'email'] }
                    ]
                },
                {
                    model: FastFood,
                    as: 'FastFood',
                    attributes: ['id', 'name', 'mainImage', 'preparationType']
                }
            ],
            order: [['createdAt', 'DESC']],
            limit: 100
        });

        const formattedItems = orderItems.map(item => {
            const raw = item.toJSON ? item.toJSON() : item;
            return {
                ...raw,
                order: raw.Order || raw.order,
                fastFood: raw.FastFood || raw.fastFood
            };
        });

        res.json({
            success: true,
            data: formattedItems
        });

    } catch (error) {
        console.error('Error fetching worker orders:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch orders',
            error: error.message
        });
    }
};

/**
 * Worker - Accept order
 * POST /api/fastfood/worker/orders/:orderItemId/accept
 */
exports.acceptOrder = async (req, res) => {
    const transaction = await sequelize.transaction();

    try {
        const { orderItemId } = req.params;
        const userId = req.user.id;

        const orderItem = await OrderItem.findByPk(orderItemId, {
            include: [
                { model: Order, as: 'Order' },
                { model: FastFood, as: 'FastFood' }
            ],
            transaction
        });

        if (!orderItem) {
            await transaction.rollback();
            return res.status(404).json({
                success: false,
                message: 'Order item not found'
            });
        }

        // Verify worker is assigned to this fastfood
        const worker = await FastFoodWorker.findOne({
            where: {
                userId,
                fastFoodId: orderItem.fastFoodId,
                isActive: true
            },
            transaction
        });

        if (!worker) {
            await transaction.rollback();
            return res.status(403).json({
                success: false,
                message: 'You are not assigned to this fastfood item'
            });
        }

        // Update order item status
        await orderItem.update({
            orderItemStatus: 'accepted',
            workerAcceptedAt: new Date(),
            workerAcceptedBy: worker.id
        }, { transaction });

        await transaction.commit();

        const currentOrder = orderItem.Order || orderItem.order || {};
        const currentFood = orderItem.FastFood || orderItem.fastFood || {};

        // Notify seller
        await createNotification(
            worker.sellerId,
            'Order Accepted 🎯',
            `${worker.name} accepted order #${currentOrder.orderNumber || ''} for ${currentFood.name || 'item'}`,
            'info'
        );

        // Notify customer
        if (currentOrder.userId || currentOrder.customerEmail || currentOrder.customerPhone) {
            await sendCustomerNotificationAcrossChannels({
                userId: currentOrder.userId,
                customerEmail: currentOrder.customerEmail,
                customerPhone: currentOrder.customerPhone,
                title: 'Order Accepted! 🎉',
                message: `Your order for ${currentFood.name || 'item'} has been accepted and is being prepared.`,
                type: 'order_update',
                data: {
                    orderId: orderItem.orderId,
                    orderNumber: currentOrder.orderNumber
                }
            });
        }

        const rawItem = orderItem.toJSON ? orderItem.toJSON() : orderItem;
        res.json({
            success: true,
            message: 'Order accepted successfully',
            data: {
                ...rawItem,
                order: rawItem.Order || rawItem.order,
                fastFood: rawItem.FastFood || rawItem.fastFood
            }
        });

    } catch (error) {
        await transaction.rollback();
        console.error('Error accepting order:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to accept order',
            error: error.message
        });
    }
};

/**
 * Worker - Mark order as packed
 * POST /api/fastfood/worker/orders/:orderItemId/packed
 */
exports.markOrderPacked = async (req, res) => {
    const transaction = await sequelize.transaction();

    try {
        const { orderItemId } = req.params;
        const userId = req.user.id;

        const orderItem = await OrderItem.findByPk(orderItemId, {
            include: [
                { model: Order, as: 'Order' },
                { model: FastFood, as: 'FastFood' }
            ],
            transaction
        });

        if (!orderItem) {
            await transaction.rollback();
            return res.status(404).json({
                success: false,
                message: 'Order item not found'
            });
        }

        // Verify worker is assigned to this fastfood
        const worker = await FastFoodWorker.findOne({
            where: {
                userId,
                fastFoodId: orderItem.fastFoodId,
                isActive: true
            },
            transaction
        });

        if (!worker) {
            await transaction.rollback();
            return res.status(403).json({
                success: false,
                message: 'You are not assigned to this fastfood item'
            });
        }

        // Update order item status
        await orderItem.update({
            orderItemStatus: 'packed',
            workerPackedAt: new Date(),
            workerPackedBy: worker.id
        }, { transaction });

        await transaction.commit();

        const currentOrder = orderItem.Order || orderItem.order || {};
        const currentFood = orderItem.FastFood || orderItem.fastFood || {};

        // Notify seller
        await createNotification(
            worker.sellerId,
            'Order Packed ✅',
            `${worker.name} packed order #${currentOrder.orderNumber || ''} for ${currentFood.name || 'item'}`,
            'info'
        );

        // Notify customer
        if (currentOrder.userId || currentOrder.customerEmail || currentOrder.customerPhone) {
            await sendCustomerNotificationAcrossChannels({
                userId: currentOrder.userId,
                customerEmail: currentOrder.customerEmail,
                customerPhone: currentOrder.customerPhone,
                title: 'Order Ready! 📦',
                message: `Your ${currentFood.name || 'item'} is packed and ready for delivery.`,
                type: 'order_update',
                data: {
                    orderId: orderItem.orderId,
                    orderNumber: currentOrder.orderNumber
                }
            });
        }

        const rawItem = orderItem.toJSON ? orderItem.toJSON() : orderItem;
        res.json({
            success: true,
            message: 'Order marked as packed',
            data: {
                ...rawItem,
                order: rawItem.Order || rawItem.order,
                fastFood: rawItem.FastFood || rawItem.fastFood
            }
        });

    } catch (error) {
        await transaction.rollback();
        console.error('Error marking order packed:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to mark order as packed',
            error: error.message
        });
    }
};

/**
 * Worker - Toggle fastfood availability
 * PATCH /api/fastfood/worker/:fastFoodId/availability
 */
exports.toggleFastFoodAvailability = async (req, res) => {
    try {
        const { fastFoodId } = req.params;
        const userId = req.user.id;
        const { isAvailable } = req.body;

        // Verify worker is assigned to this fastfood
        const worker = await FastFoodWorker.findOne({
            where: {
                userId,
                fastFoodId,
                isActive: true
            }
        });

        if (!worker) {
            return res.status(403).json({
                success: false,
                message: 'You are not assigned to this fastfood item'
            });
        }

        // Check if worker has permission
        let perms = worker.permissions;
        if (typeof perms === 'string') {
            try { perms = JSON.parse(perms); } catch (e) { }
        }
        if (perms && perms.toggleAvailability === false) {
            return res.status(403).json({
                success: false,
                message: 'You do not have permission to toggle availability'
            });
        }

        const fastFood = await FastFood.findByPk(fastFoodId, {
            attributes: ['id', 'name', 'vendor', 'isActive', 'approved']
        });

        if (!fastFood) {
            return res.status(404).json({
                success: false,
                message: 'FastFood item not found'
            });
        }

        await fastFood.update({ isAvailable });

        // Notify seller
        await createNotification(
            worker.sellerId,
            'Availability Updated',
            `${worker.name} ${isAvailable ? 'enabled' : 'disabled'} ${fastFood.name}`,
            'info'
        );

        res.json({
            success: true,
            message: `FastFood ${isAvailable ? 'enabled' : 'disabled'} successfully`,
            data: { isAvailable }
        });

    } catch (error) {
        console.error('Error toggling availability:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to toggle availability',
            error: error.message
        });
    }
};

module.exports = exports;
