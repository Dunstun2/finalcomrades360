const { Wallet, Transaction, sequelize } = require('../database/models.registry');
const { Op } = require('sequelize');

/**
 * Credits the pending balance of a user and creates a pending transaction.
 * Includes idempotency check to prevent double-crediting for the same order.
 */
const creditPending = async (userId, amount, description, orderId = null, transaction = null, walletType = null) => {
    if (amount <= 0) return;

    // 1. Idempotency Check: Prevent duplicate pending credits for the same order and description
    if (orderId) {
        const existingTx = await Transaction.findOne({
            where: {
                userId,
                orderId,
                type: 'credit',
                status: 'pending',
                // Description check helps differentiate between different commission items in the same order
                description
            },
            transaction
        });
        if (existingTx) {
            console.log(`[walletHelpers] Skip creditPending: Transaction already exists for order ${orderId}`);
            return;
        }
    }

    let wallet = await Wallet.findOne({
        where: { userId },
        transaction,
        lock: transaction ? transaction.LOCK.UPDATE : false
    });

    if (!wallet) {
        wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction });
    }

    // 2. Atomic Update: Use sequelize.literal to prevent race conditions
    await wallet.update({
        pendingBalance: sequelize.literal(`pendingBalance + ${amount}`)
    }, { transaction });

    await Transaction.create({
        userId,
        amount,
        type: 'credit',
        status: 'pending',
        description,
        orderId,
        walletType
    }, { transaction });
};

/**
 * Moves funds from pendingBalance to successBalance and updates transaction status.
 * Includes protection against double-processing.
 */
const moveToSuccess = async (userId, amount, orderNumber, description, orderId = null, transaction = null, walletType = null) => {
    const numericAmount = Number(amount || 0);
    if (!userId || numericAmount <= 0) return false;

    const { PlatformConfig } = require('../database/models.registry');

    let wallet = await Wallet.findOne({
        where: { userId },
        transaction,
        lock: transaction ? transaction.LOCK.UPDATE : false
    });
    if (!wallet && orderId && walletType) {
        wallet = await Wallet.create(
            { userId, balance: 0, pendingBalance: 0, successBalance: 0 },
            { transaction }
        );
    }
    if (!wallet) return false;

    const isSqlite = sequelize.getDialect() === 'sqlite';
    const maxFunc = isSqlite ? 'MAX' : 'GREATEST';

    // 1. Find the pending transaction to clear
    const txWhere = { userId, status: 'pending' };
    if (orderId) {
        txWhere.orderId = orderId;
    } else {
        txWhere.description = { [Op.like]: `%#${orderNumber}%` };
    }
    if (walletType) {
        txWhere.walletType = walletType;
    }

    let tx = await Transaction.findOne({
        where: txWhere,
        transaction,
        lock: transaction ? transaction.LOCK.UPDATE : false
    });

    if (tx) {
        // Pending -> Success transition
        const clearAmt = Number(tx.amount || numericAmount) || numericAmount;
        await wallet.update({
            pendingBalance: sequelize.literal(`${maxFunc}(0, pendingBalance - ${clearAmt})`),
            successBalance: sequelize.literal(`successBalance + ${clearAmt}`)
        }, { transaction });

        await tx.update({
            status: 'success',
            walletType: walletType || tx.walletType,
            description: String(tx.description || description || '').includes('(Cleared)')
                ? tx.description
                : `${tx.description || description} (Cleared)`
        }, { transaction });
    } else {
        // Guard against double-crediting if already cleared or paid for this order + role
        if (orderId) {
            const alreadyProcessed = await Transaction.findOne({
                where: {
                    userId,
                    orderId,
                    type: 'credit',
                    status: { [Op.in]: ['success', 'completed'] },
                    ...(walletType ? { walletType } : {})
                },
                transaction
            });
            if (alreadyProcessed) {
                return false;
            }
        }

        // Direct fallback credit into Success (e.g., Station Manager fee finalized on completion,
        // or delivery/order completed when no prior pending credit existed)
        if (!orderId || !walletType) {
            console.warn(`[walletHelpers] No pending transaction found for order ${orderId || orderNumber}. Skipping moveToSuccess.`);
            return false;
        }

        await wallet.update({
            successBalance: sequelize.literal(`successBalance + ${numericAmount}`)
        }, { transaction });

        tx = await Transaction.create({
            userId,
            amount: numericAmount,
            type: 'credit',
            status: 'success',
            description: `${description || `Earning for Order #${orderNumber}`} (Cleared)`,
            orderId,
            walletType
        }, { transaction });
    }

    const successTxId = tx.id;
    const settledAmount = Number(tx.amount || numericAmount);

    // 4. CHECK FOR AUTOMATIC PAYOUT / VERIFICATION MODE
    try {
        const autoPayoutConfig = await PlatformConfig.findOne({
            where: { key: 'automatic_delivery_payout_enabled' },
            transaction
        });

        const autoVerifyConfig = await PlatformConfig.findOne({
            where: { key: 'automatic_earning_verification_enabled' },
            transaction
        });

        const isDeliveryAgent = walletType === 'delivery_agent' || tx.walletType === 'delivery_agent';
        const shouldAutoVerify =
            (isDeliveryAgent && autoPayoutConfig?.value === 'true') ||
            (!isDeliveryAgent && autoVerifyConfig?.value === 'true');

        if (shouldAutoVerify) {
            console.log(`[walletHelpers] Auto-verification triggered for user ${userId} (${walletType || 'unknown role'}). Moving ${settledAmount} to balance.`);
            await moveToPaid(userId, settledAmount, successTxId, transaction);
        }
    } catch (error) {
        console.error('[walletHelpers] Error checking automatic verification configs:', error);
    }

    return true;
};

/**
 * Moves funds from successBalance to withdrawable role/wallet balance and updates transaction status.
 * For earner role transactions (seller, marketer, delivery_agent, service_provider, station_manager),
 * funds stay in that role wallet until transferred to the Main (Customer) Wallet.
 */
const moveToPaid = async (userId, amount, transactionId = null, transaction = null) => {
    if (amount <= 0) return;

    const wallet = await Wallet.findOne({
        where: { userId },
        transaction,
        lock: transaction ? transaction.LOCK.UPDATE : false
    });

    if (wallet) {
        const isSqlite = sequelize.getDialect() === 'sqlite';
        const maxFunc = isSqlite ? 'MAX' : 'GREATEST';
        const roleScopedTypes = new Set(['seller', 'marketer', 'delivery_agent', 'service_provider', 'station_manager']);

        let tx = null;
        if (transactionId) {
            tx = await Transaction.findByPk(transactionId, {
                transaction,
                lock: transaction ? transaction.LOCK.UPDATE : false
            });
        }

        const isRoleScoped = tx && roleScopedTypes.has(tx.walletType);
        const walletUpdates = {
            successBalance: sequelize.literal(`${maxFunc}(0, successBalance - ${amount})`)
        };

        // Only credit Main Wallet.balance directly when the payout is not held inside an isolated role wallet
        if (!isRoleScoped) {
            walletUpdates.balance = sequelize.literal(`balance + ${amount}`);
        }

        await wallet.update(walletUpdates, { transaction });

        if (tx && tx.status !== 'completed') {
            await tx.update({ status: 'completed', description: tx.description + ' (Paid)' }, { transaction });
        }
    }
};

/**
 * Reverts a pending credit (e.g. if assignment is rejected/cancelled).
 */
const revertPending = async (userId, amount, orderId, transaction = null, walletType = null) => {
    if (amount <= 0) return;

    const wallet = await Wallet.findOne({
        where: { userId },
        transaction,
        lock: transaction ? transaction.LOCK.UPDATE : false
    });

    if (wallet) {
        const isSqlite = sequelize.getDialect() === 'sqlite';
        const maxFunc = isSqlite ? 'MAX' : 'GREATEST';

        // Find the pending transaction first to ensure it exists and hasn't been reverted yet
        const txWhere = { userId, orderId, status: 'pending' };
        if (walletType) txWhere.walletType = walletType;

        const tx = await Transaction.findOne({
            where: txWhere,
            transaction,
            lock: transaction ? transaction.LOCK.UPDATE : false
        });

        if (tx) {
            await wallet.update({
                pendingBalance: sequelize.literal(`${maxFunc}(0, pendingBalance - ${amount})`)
            }, { transaction });

            await tx.update({
                status: 'cancelled',
                description: tx.description + ' (Reverted/Rejected)'
            }, { transaction });
        }
    }
};

/**
 * Shared order-delivery clearance: moves Seller, Service Provider, and Marketer earnings
 * from Pending ('pending') to Success ('success', or 'completed' when auto-verify is enabled).
 */
const clearOrderRoleEarnings = async (order, transaction = null) => {
    if (!order || !order.id) return;
    const { OrderItem, Commission, Product, FastFood, Service } = require('../database/models.registry');

    const items = await OrderItem.findAll({
        where: { orderId: order.id },
        include: [
            { model: Product, attributes: ['id', 'sellerId', 'basePrice'], required: false },
            { model: FastFood, attributes: ['id', 'vendor', 'basePrice'], required: false },
            { model: Service, attributes: ['id', 'userId', 'basePrice'], required: false }
        ],
        transaction
    });

    const ownerTotals = new Map();
    for (const item of items) {
        const isService = item.itemType === 'service' || !!item.serviceId;
        const walletType = isService ? 'service_provider' : 'seller';
        const ownerId =
            item.sellerId ||
            item.Product?.sellerId ||
            item.FastFood?.vendor ||
            item.Service?.userId ||
            order.sellerId;

        if (!ownerId) continue;
        const qty = Number(item.quantity || 1);
        const unitBase = Number(
            item.Product?.basePrice ||
            item.FastFood?.basePrice ||
            item.Service?.basePrice ||
            item.price ||
            0
        );
        const itemAmount = unitBase > 0 ? unitBase * qty : Number(item.total || 0);
        if (itemAmount <= 0) continue;

        const key = `${ownerId}:${walletType}`;
        const prev = ownerTotals.get(key) || { ownerId, walletType, amount: 0 };
        prev.amount += itemAmount;
        ownerTotals.set(key, prev);
    }

    // Fallback for single-seller orders without hydrated OrderItems
    if (ownerTotals.size === 0 && order.sellerId) {
        const fallbackAmt = Math.max(0, Number(order.total || 0) - Number(order.deliveryFee || 0));
        if (fallbackAmt > 0) {
            ownerTotals.set(`${order.sellerId}:seller`, {
                ownerId: order.sellerId,
                walletType: 'seller',
                amount: fallbackAmt
            });
        }
    }

    for (const entry of ownerTotals.values()) {
        await moveToSuccess(
            entry.ownerId,
            Number(entry.amount.toFixed(2)),
            order.orderNumber,
            entry.walletType === 'service_provider'
                ? `Service Earning for Order #${order.orderNumber}`
                : `Sale Earning for Order #${order.orderNumber}`,
            order.id,
            transaction,
            entry.walletType
        );
    }

    // Clear all pending commissions for marketers involved in this order
    const commissions = await Commission.findAll({
        where: { orderId: order.id },
        transaction
    });
    let totalCommission = 0;
    for (const comm of commissions) {
        totalCommission += Number(comm.commissionAmount || 0);
        if (comm.status === 'pending') {
            await moveToSuccess(
                comm.marketerId,
                comm.commissionAmount,
                order.orderNumber,
                `Commission Earning for Order #${order.orderNumber}`,
                order.id,
                transaction,
                'marketer'
            );
            await comm.update({ status: 'success' }, { transaction });
        }
    }

    return { totalCommission };
};

const DEFAULT_WITHDRAWAL_TIERS = [
    { min: 100, max: 500, feeType: 'flat', fee: 15, feePercent: 0 },
    { min: 501, max: 1500, feeType: 'flat', fee: 25, feePercent: 0 },
    { min: 1501, max: 5000, feeType: 'flat', fee: 45, feePercent: 0 },
    { min: 5001, max: 20000, feeType: 'flat', fee: 75, feePercent: 0 },
    { min: 20001, max: null, feeType: 'flat', fee: 120, feePercent: 0 }
];

/**
 * Calculates a tiered withdrawal fee based on the amount and settings.
 */
const calculateWithdrawalFee = (amount, settings) => {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return 0;

    const rawTiers = Array.isArray(settings?.withdrawalTiers) && settings.withdrawalTiers.length > 0
        ? settings.withdrawalTiers
        : DEFAULT_WITHDRAWAL_TIERS;

    const sortedTiers = [...rawTiers]
        .filter(t => t && Number.isFinite(Number(t.min)))
        .sort((a, b) => Number(a.min) - Number(b.min));

    if (sortedTiers.length === 0) return 0;

    let matched = sortedTiers.find(t => {
        const minVal = Number(t.min) || 0;
        const hasFiniteMax = t.max !== null && t.max !== undefined && t.max !== '' && Number.isFinite(Number(t.max)) && Number(t.max) > 0;
        const maxVal = hasFiniteMax ? Number(t.max) : Infinity;
        return numericAmount >= minVal && numericAmount <= maxVal;
    });

    if (!matched) {
        const firstMin = Number(sortedTiers[0].min) || 0;
        matched = numericAmount < firstMin ? sortedTiers[0] : sortedTiers[sortedTiers.length - 1];
    }

    let fee = 0;
    if (matched.feeType === 'percent' && Number(matched.feePercent) > 0) {
        fee = Math.round((Number(matched.feePercent) / 100) * numericAmount);
    } else {
        fee = Math.round(Number(matched.fee) || 0);
    }

    return Math.max(0, Math.min(fee, numericAmount));
};

/**
 * Calculates isolated balances per role and overall spendable balance for a user.
 * Prevents cross-role contamination where one role's pending/clearing/withdrawable
 * balance leaks into another role's dashboard.
 */
const getUserRoleBalances = async (userId, transaction = null) => {
    const roles = ['customer', 'seller', 'marketer', 'delivery_agent', 'service_provider', 'station_manager'];

    let wallet = await Wallet.findOne({
        where: { userId },
        transaction,
        lock: transaction ? transaction.LOCK.UPDATE : false
    });
    if (!wallet) {
        wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction });
    }

    const txs = await Transaction.findAll({
        where: { userId },
        transaction,
        raw: true
    });

    const summary = {};
    for (const r of roles) {
        summary[r] = { credited: 0, debited: 0, withdrawable: 0, pending: 0, success: 0 };
    }
    summary['unassigned'] = { credited: 0, debited: 0, withdrawable: 0, pending: 0, success: 0 };

    for (const tx of txs) {
        const roleKey = tx.walletType && summary[tx.walletType] ? tx.walletType : 'unassigned';
        const amt = Number(tx.amount) || 0;
        if (tx.type === 'credit') {
            if (tx.status === 'completed') summary[roleKey].credited += amt;
            else if (tx.status === 'pending' || tx.status === 'pending_deposit') summary[roleKey].pending += amt;
            else if (tx.status === 'success') summary[roleKey].success += amt;
        } else if (tx.type === 'debit') {
            if (tx.status === 'completed' || tx.status === 'pending') {
                summary[roleKey].debited += amt;
            }
        }
    }

    for (const k of Object.keys(summary)) {
        summary[k].withdrawable = Math.max(0, Number((summary[k].credited - summary[k].debited).toFixed(2)));
        summary[k].pending = Number(summary[k].pending.toFixed(2));
        summary[k].success = Number(summary[k].success.toFixed(2));
        summary[k].credited = Number(summary[k].credited.toFixed(2));
        summary[k].debited = Number(summary[k].debited.toFixed(2));
    }

    return {
        walletRecord: wallet,
        totalSpendableBalance: wallet.balance || 0,
        totalPendingBalance: wallet.pendingBalance || 0,
        totalSuccessBalance: wallet.successBalance || 0,
        roles: summary
    };
};

/**
 * Allows a user to allocate/transfer money they generated as a seller, marketer, 
 * or delivery agent into their customer shopping balance.
 */
const transferEarningsToCustomerWallet = async (userId, sourceRole, amount, note = '') => {
    if (!amount || Number(amount) <= 0) {
        throw new Error('Transfer amount must be greater than 0');
    }
    const transferAmount = Number(amount);

    const t = await sequelize.transaction();
    try {
        const roleData = await getUserRoleBalances(userId, t);
        const sourceRoleSummary = roleData.roles[sourceRole];

        if (!sourceRoleSummary) {
            await t.rollback();
            throw new Error(`Invalid source role: ${sourceRole}`);
        }

        if (sourceRoleSummary.withdrawable < transferAmount) {
            await t.rollback();
            throw new Error(`Insufficient available earnings in ${sourceRole.replace('_', ' ')}. Available: KES ${sourceRoleSummary.withdrawable}`);
        }

        const roleLabel = sourceRole.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());

        // Get wallet with lock
        const wallet = await Wallet.findOne({
            where: { userId },
            transaction: t,
            lock: t.LOCK.UPDATE
        });

        if (!wallet) {
            await t.rollback();
            throw new Error('Wallet not found');
        }

        // 1. Debit from source role
        await Transaction.create({
            userId,
            amount: transferAmount,
            type: 'debit',
            status: 'completed',
            description: `Transfer to Customer Shopping Wallet from ${roleLabel} Earnings`,
            note: note || `Converted ${roleLabel} earnings to customer shopping balance`,
            walletType: sourceRole
        }, { transaction: t });

        // 2. Credit to customer role
        await Transaction.create({
            userId,
            amount: transferAmount,
            type: 'credit',
            status: 'completed',
            description: `Funded from ${roleLabel} Earnings`,
            note: note || `Received from ${roleLabel} earnings`,
            walletType: 'customer'
        }, { transaction: t });

        // 3. Move funds from the role wallet into the Main (Customer) Wallet balance
        await wallet.increment({ balance: transferAmount }, { transaction: t });
        await wallet.reload({ transaction: t });

        console.log(`💰 [Helper Transfer] User ${userId}: Transferred KES ${transferAmount} from ${sourceRole} to Main Wallet. New Main Wallet balance: KES ${wallet.balance}`);

        await t.commit();

        // Non-blocking customer + admin notifications and real-time socket sync
        try {
            const { User } = require('../database/models.registry');
            const { notifyEarningsTransferred, notifyAdminsWalletEvent } = require('./notificationHelpers');
            const actor = await User.findByPk(userId, { attributes: ['id', 'name', 'email'], raw: true });
            await Promise.all([
                notifyEarningsTransferred(userId, sourceRole, transferAmount, wallet.balance),
                notifyAdminsWalletEvent(
                    '🔄 Role Wallet Transfer',
                    `${actor?.name || `User #${userId}`} transferred KES ${transferAmount.toLocaleString('en-KE')} from ${roleLabel} earnings into Main Wallet (New balance: KES ${Number(wallet.balance || 0).toLocaleString('en-KE')}).`,
                    'info'
                )
            ]);
        } catch (notifyErr) {
            console.warn('[transferEarningsToCustomerWallet] Notification failed:', notifyErr.message);
        }

        try {
            const { getIO } = require('../realtime/socket');
            const io = getIO();
            if (io) {
                io.to(`user:${userId}`).emit('realtime:update', { scope: 'wallet', action: 'role_transfer', sourceRole, amount: transferAmount });
            }
        } catch (_) { }

        return {
            success: true,
            message: `Successfully transferred KES ${transferAmount} from ${roleLabel} earnings to your Main Wallet.`,
            transferredAmount: transferAmount,
            sourceRole,
            newBalance: wallet.balance,
            totalAccountBalance: wallet.balance
        };
    } catch (err) {
        if (!t.finished) await t.rollback();
        throw err;
    }
};

module.exports = {
    creditPending,
    moveToSuccess,
    moveToPaid,
    revertPending,
    clearOrderRoleEarnings,
    DEFAULT_WITHDRAWAL_TIERS,
    calculateWithdrawalFee,
    getUserRoleBalances,
    transferEarningsToCustomerWallet
};
