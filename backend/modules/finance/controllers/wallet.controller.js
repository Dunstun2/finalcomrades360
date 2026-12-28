const { User, Wallet, Transaction, PlatformConfig, sequelize, Subscription, Plan, Benefit, Feature } = require('../../../database/models.registry');
const { calculateWithdrawalFee, getUserRoleBalances, transferEarningsToCustomerWallet } = require('../../../utils/walletHelpers');
const {
  createNotification,
  notifyDepositRequested,
  notifyDepositConfirmed,
  notifyDepositRejected,
  notifyWithdrawalRequested,
  notifyWithdrawalApproved,
  notifyWithdrawalRejected,
  notifyAdminsWalletEvent
} = require('../../../utils/notificationHelpers');

// Admin endpoints for withdrawal management
const getAdminWithdrawals = async (req, res) => {
  try {
    const { status = 'pending', role, limit = 50, offset = 0 } = req.query;

    const where = { type: 'debit', status: status };
    if (role) where.walletType = role;

    const { count, rows } = await Transaction.findAndCountAll({
      where,
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone'] }],
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    const formatted = rows.map(tx => {
      let meta = {};
      try { meta = JSON.parse(tx.metadata || '{}'); } catch (e) { }

      return {
        id: tx.id,
        userId: tx.userId,
        userName: tx.user?.name || 'Unknown',
        userEmail: tx.user?.email,
        userPhone: tx.user?.phone,
        amount: tx.amount,
        fee: tx.fee || 0,
        netAmount: (tx.amount - (tx.fee || 0)),
        status: tx.status,
        description: tx.description,
        note: tx.note,
        walletType: tx.walletType,
        paymentMethod: meta.method || 'unknown',
        paymentDetails: meta.details,
        isExpress: meta.isExpress || false,
        createdAt: tx.createdAt,
        metadata: meta
      };
    });

    res.json({
      success: true,
      total: count,
      limit: parseInt(limit),
      offset: parseInt(offset),
      data: formatted
    });
  } catch (error) {
    console.error('[getAdminWithdrawals] Error:', error);
    res.status(500).json({ error: 'Failed to fetch withdrawals' });
  }
};

const approveWithdrawal = async (req, res) => {
  const { txId } = req.params;
  const { note, confirmationReference } = req.body;

  const t = await sequelize.transaction();
  try {
    const tx = await Transaction.findByPk(txId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!tx || tx.status !== 'pending') {
      await t.rollback();
      return res.status(400).json({ error: 'Transaction not found or not pending' });
    }

    const user = await User.findByPk(tx.userId);

    await tx.update({
      status: 'completed',
      description: tx.description + ' (APPROVED)',
      note: `${tx.note || ''} | Admin note: ${note || ''} | Ref: ${confirmationReference || 'N/A'}`
    }, { transaction: t });

    await t.commit();

    // Notify customer about approval (multi-channel: in-app + WhatsApp/SMS/Email)
    try {
      await notifyWithdrawalApproved(tx.userId, tx.amount, tx.fee || 0, confirmationReference);
    } catch (notifyErr) {
      console.error('Error notifying user of withdrawal approval:', notifyErr.message);
    }

    res.json({
      success: true,
      message: 'Withdrawal approved successfully',
      transactionId: txId
    });
  } catch (error) {
    await t.rollback();
    console.error('[approveWithdrawal] Error:', error);
    res.status(500).json({ error: 'Failed to approve withdrawal' });
  }
};

const rejectWithdrawal = async (req, res) => {
  const { txId } = req.params;
  const { reason } = req.body;

  const t = await sequelize.transaction();
  try {
    const tx = await Transaction.findByPk(txId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!tx || tx.status !== 'pending') {
      await t.rollback();
      return res.status(400).json({ error: 'Transaction not found or not pending' });
    }

    const user = await User.findByPk(tx.userId);

    // Refund the amount back to wallet
    let wallet = await Wallet.findOne({ where: { userId: tx.userId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!wallet) {
      wallet = await Wallet.create({ userId: tx.userId, balance: 0 }, { transaction: t });
    }

    await wallet.increment({ balance: tx.amount }, { transaction: t });

    // Update withdrawal transaction status
    await tx.update({
      status: 'cancelled',
      description: tx.description + ' (REJECTED)',
      note: `Rejection reason: ${reason || 'No reason provided'} | Original note: ${tx.note || ''}`
    }, { transaction: t });

    // Create refund transaction record
    await Transaction.create({
      userId: tx.userId,
      amount: tx.amount,
      type: 'credit',
      status: 'completed',
      description: `Refund: Withdrawal rejection for ${tx.description}`,
      note: `Refunded KES ${tx.amount} due to withdrawal rejection: ${reason || 'No reason provided'}`,
      walletType: tx.walletType
    }, { transaction: t });

    await t.commit();

    // Notify customer about rejection (multi-channel: in-app + WhatsApp/SMS/Email)
    try {
      await notifyWithdrawalRejected(tx.userId, tx.amount, reason);
    } catch (notifyErr) {
      console.error('Error notifying user of withdrawal rejection:', notifyErr.message);
    }

    res.json({
      success: true,
      message: 'Withdrawal rejected and amount refunded',
      transactionId: txId
    });
  } catch (error) {
    await t.rollback();
    console.error('[rejectWithdrawal] Error:', error);
    res.status(500).json({ error: 'Failed to reject withdrawal' });
  }
};

const getAdminWithdrawalStats = async (req, res) => {
  try {
    const stats = {
      pending: await Transaction.count({ where: { type: 'debit', status: 'pending' } }),
      completed: await Transaction.count({ where: { type: 'debit', status: 'completed' } }),
      cancelled: await Transaction.count({ where: { type: 'debit', status: 'cancelled' } }),
      totalPendingAmount: 0,
      avgProcessingTime: 0
    };

    const pendingTxs = await Transaction.findAll({
      where: { type: 'debit', status: 'pending' },
      attributes: ['amount']
    });

    stats.totalPendingAmount = pendingTxs.reduce((sum, tx) => sum + (tx.amount || 0), 0);

    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('[getAdminWithdrawalStats] Error:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
};

const getWallet = async (req, res) => {
  try {
    const userId = req.user.id;

    // Get role-isolated balances & overall wallet
    const roleData = await getUserRoleBalances(userId);
    const customerSummary = roleData.roles['customer'] || { withdrawable: 0, pending: 0, success: 0, credited: 0, debited: 0 };

    // Get customer-facing transactions
    const transactions = await Transaction.findAll({
      where: { userId, walletType: ['customer', null] }, // null fallback for legacy
      order: [['createdAt', 'DESC']]
    });

    // Calculate total earnings generated across earner roles (seller, marketer, delivery, etc.)
    const earnerRoles = ['seller', 'marketer', 'delivery_agent', 'service_provider'];
    let totalGeneratedEarnings = 0;
    const generatedBreakdown = {};
    for (const roleKey of earnerRoles) {
      const rData = roleData.roles[roleKey] || { withdrawable: 0, pending: 0, credited: 0 };
      if (rData.withdrawable > 0 || rData.pending > 0 || rData.credited > 0) {
        generatedBreakdown[roleKey] = {
          withdrawable: rData.withdrawable,
          pending: rData.pending,
          totalEarned: rData.credited
        };
        totalGeneratedEarnings += rData.withdrawable;
      }
    }

    res.json({
      balance: customerSummary.withdrawable, // Isolated Customer Shopping Wallet Spendable Balance
      customerBalance: customerSummary.withdrawable,
      totalAccountBalance: roleData.totalSpendableBalance,
      pendingBalance: customerSummary.pending,
      successBalance: customerSummary.success,
      totalGeneratedEarnings,
      generatedBreakdown,
      transactions: transactions.map(tx => ({
        id: tx.id,
        amount: tx.amount,
        type: tx.type,
        status: tx.status,
        description: tx.description || tx.note || 'Transaction',
        createdAt: tx.createdAt
      }))
    });
  } catch (error) {
    console.error('Error in getWallet:', error);
    res.status(500).json({ error: 'Failed to fetch wallet' });
  }
};

const getUserWallet = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = id;

    // Get or create wallet
    let wallet = await Wallet.findOne({ where: { userId } });
    if (!wallet) {
      wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 });
    }

    res.json({
      balance: wallet.balance || 0,
      pendingBalance: wallet.pendingBalance || 0,
      successBalance: wallet.successBalance || 0
    });
  } catch (error) {
    console.error('Error in getUserWallet:', error);
    res.status(500).json({ error: 'Failed to fetch user wallet' });
  }
};

const creditWallet = async (req, res) => {
  const { amount, note } = req.body;
  if (!amount || amount <= 0) return res.status(400).json({ error: "Invalid amount" });

  const t = await sequelize.transaction();
  try {
    const userId = req.user.id;
    let wallet = await Wallet.findOne({
      where: { userId },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!wallet) {
      wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction: t });
    }

    await wallet.increment({ balance: amount }, { transaction: t });

    await Transaction.create({
      userId,
      amount,
      type: "credit",
      status: "completed",
      description: note || "Top-up",
      walletType: 'customer'
    }, { transaction: t });

    await t.commit();

    // Refresh wallet to get new balance
    await wallet.reload();

    // Notify customer
    try {
      await createNotification(
        userId,
        '💰 Wallet Credited',
        `KES ${amount.toFixed(2)} has been added to your wallet. ${note || 'Balance updated.'}`,
        'success'
      );
    } catch (notifyErr) {
      console.error('Error sending credit notification:', notifyErr.message);
    }

    res.json({ message: "Wallet credited", balance: wallet.balance });
  } catch (error) {
    await t.rollback();
    console.error('Error in creditWallet:', error);
    res.status(500).json({ error: 'Failed to credit wallet' });
  }
};

const withdraw = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { amount, paymentMethod, paymentDetails, paymentMeta } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role || 'customer';

    if (!amount || amount <= 0) {
      await t.rollback();
      return res.status(400).json({ error: "Invalid withdrawal amount" });
    }

    // 0. Check User Status
    const user = await User.findByPk(userId, { transaction: t });
    if (!user) {
      await t.rollback();
      return res.status(404).json({ error: "User not found" });
    }

    if (user.isDeactivated || user.isSuspended) {
      await t.rollback();
      return res.status(403).json({ error: "Your account is suspended. Withdrawals are disabled." });
    }

    // 1. Get Wallet with LOCK
    let wallet = await Wallet.findOne({
      where: { userId },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!wallet) {
      wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction: t });
    }

    // 2. Load Finance Settings
    let financeSettings = {};
    try {
      const configRecord = await PlatformConfig.findOne({
        where: { key: 'finance_settings' },
        transaction: t
      });
      if (configRecord) {
        financeSettings = typeof configRecord.value === 'string' ? JSON.parse(configRecord.value) : configRecord.value;
      }
    } catch (err) {
      console.warn('⚠️ Could not fetch finance settings:', err.message);
    }

    const isCustomerWalletTransfer = paymentMethod === 'customer_wallet';

    // 3. Validate Minimum Payout Threshold
    const thresholds = financeSettings.minPayout || {};
    const minAmount = isCustomerWalletTransfer ? 10 : (thresholds[userRole] || 500);
    if (amount < minAmount) {
      await t.rollback();
      return res.status(400).json({
        error: isCustomerWalletTransfer
          ? 'Minimum transfer to Customer Wallet is KES 10'
          : `Minimum withdrawal amount for ${userRole.replace('_', ' ')} is KES ${minAmount}`
      });
    }

    // 4. Calculate Fee (0 fee for internal transfer to Customer Wallet)
    const fee = isCustomerWalletTransfer ? 0 : calculateWithdrawalFee(amount, financeSettings);
    const netAmount = Math.max(0, amount - fee);

    // 5. Determine Wallet Type
    let walletType = 'customer';
    const metaLabels = { nameKey: 'userName', role: userRole };

    if (userRole === 'seller') {
      walletType = 'seller';
      metaLabels.nameKey = 'sellerName';
    } else if (userRole === 'marketer') {
      walletType = 'marketer';
      metaLabels.nameKey = 'marketerName';
    } else if (userRole === 'delivery_agent') {
      walletType = 'delivery_agent';
      metaLabels.nameKey = 'agentName';
    } else if (userRole === 'service_provider') {
      walletType = 'service_provider';
      metaLabels.nameKey = 'providerName';
    }

    // Role-isolated balance check to avoid draining other roles' funds (applies to customer too)
    const roleData = await getUserRoleBalances(userId, t);
    const roleAvail = roleData.roles[walletType]?.withdrawable || 0;
    if (roleAvail < amount) {
      await t.rollback();
      return res.status(400).json({
        error: `Insufficient withdrawable balance for ${userRole.replace('_', ' ')}. Available: KES ${roleAvail}`
      });
    }

    // 5.8 Handle Instant Transfer to Customer Wallet (0 fee, instant confirmation)
    if (isCustomerWalletTransfer) {
      const roleNameFormatted = userRole.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());

      // 1. Debit from source earner role
      const tx = await Transaction.create({
        userId,
        amount,
        type: "debit",
        status: "completed",
        description: `Transfer to Customer Shopping Wallet from ${roleNameFormatted} Earnings`,
        note: `Internal zero-fee transfer of KES ${amount} to spendable customer shopping wallet`,
        fee: 0,
        walletType: walletType
      }, { transaction: t });

      // 2. Credit to customer role
      await Transaction.create({
        userId,
        amount,
        type: "credit",
        status: "completed",
        description: `Funded from ${roleNameFormatted} Earnings`,
        note: `Received from ${roleNameFormatted} earnings transfer`,
        walletType: 'customer'
      }, { transaction: t });

      // 3. Recompute updated customer spendable balance without double-counting Wallet.balance
      const customerBefore = Number(roleData.roles?.customer?.withdrawable || 0);
      const newCustomerBalance = Number((customerBefore + Number(amount)).toFixed(2));
      const currentTotalBalance = Number(wallet.balance || 0);
      if (currentTotalBalance < newCustomerBalance) {
        await wallet.update({ balance: newCustomerBalance }, { transaction: t });
      }
      await wallet.reload({ transaction: t });

      console.log(`💰 [Wallet Transfer] User ${userId}: Transferred KES ${amount} from ${walletType} to customer wallet. Customer balance: KES ${newCustomerBalance} (Account total: KES ${wallet.balance})`);

      await t.commit();

      return res.json({
        success: true,
        message: `Successfully transferred KES ${amount} from ${roleNameFormatted} earnings to your Customer Shopping Wallet!`,
        balance: newCustomerBalance,
        totalAccountBalance: wallet.balance,
        fee: 0,
        netAmount: amount,
        transactionId: tx.id
      });
    }

    // 5.5 Check express_payout subscription benefit
    let isExpress = false;
    try {
      const activeSubs = await Subscription.findAll({
        where: { userId, status: ['Active', 'Trial'] },
        include: [{ model: Plan, as: 'plan', include: [{ model: Benefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }] }]
      });

      for (const sub of activeSubs) {
        const benefit = (sub.plan?.benefits || []).some(b => b.feature?.code === 'express_payout');
        if (benefit) {
          isExpress = true;
          break;
        }
      }
    } catch (subErr) {
      console.warn('[Withdrawal] Subscription check failed (non-blocking):', subErr.message);
    }

    // 6. Build Metadata
    const metaObj = {
      method: paymentMethod || 'mpesa',
      details: paymentDetails || user.phone,
      [metaLabels.nameKey]: user.name,
      role: metaLabels.role,
      requestedAmount: amount,
      withdrawalFee: fee,
      netAmountToPay: netAmount,
      isExpress: isExpress,
      ...(paymentMeta || {})
    };

    // 7. Execute Withdrawal (keep aggregate Wallet.balance safely clamped; roleAvail governs per-role limit)
    const nextAggregateBalance = Math.max(0, Number((Number(wallet.balance || 0) - Number(amount)).toFixed(2)));
    await wallet.update({ balance: nextAggregateBalance }, { transaction: t });

    const tx = await Transaction.create({
      userId,
      amount,
      type: "debit",
      status: "pending",
      description: `${isExpress ? '[EXPRESS] ' : ''}Withdrawal Request (${paymentMethod === 'bank' ? 'Bank Transfer' : 'M-Pesa'})`,
      note: `${isExpress ? '⭐️ EXPRESS PAYOUT ⭐️ ' : ''}${userRole.charAt(0).toUpperCase() + userRole.slice(1).replace('_', ' ')} requested payout of KES ${amount}. Fee: KES ${fee}. Net to Pay: KES ${netAmount}.`,
      metadata: JSON.stringify(metaObj),
      fee: fee,
      walletType: walletType
    }, { transaction: t });

    await t.commit();

    // Notify customer about withdrawal request (multi-channel: in-app + WhatsApp/SMS/Email)
    try {
      await notifyWithdrawalRequested(userId, amount, fee, netAmount, paymentMethod);
    } catch (notifyErr) {
      console.error('Error sending withdrawal notification to customer:', notifyErr.message);
    }

    // Notify admins about new withdrawal request (in-app only)
    try {
      const paymentMethodLabel = paymentMethod === 'bank' ? 'Bank Transfer' : 'M-Pesa';
      const userRoleLabel = userRole.charAt(0).toUpperCase() + userRole.slice(1).replace('_', ' ');
      await notifyAdminsWalletEvent(
        '🔔 New Withdrawal Request',
        `${user.name} (${userRoleLabel}) submitted a ${paymentMethodLabel} withdrawal: KES ${Number(amount).toFixed(2)} | Fee: KES ${Number(fee).toFixed(2)} | Net: KES ${Number(netAmount).toFixed(2)}`
      );
    } catch (adminNotifyErr) {
      console.error('Error sending withdrawal notification to admins:', adminNotifyErr.message);
    }

    res.json({
      success: true,
      message: "Withdrawal request submitted successfully",
      balance: Math.max(0, Number((roleAvail - Number(amount)).toFixed(2))),
      totalAccountBalance: nextAggregateBalance,
      fee,
      netAmount,
      transactionId: tx.id
    });

  } catch (error) {
    await t.rollback();
    console.error('Error in unified withdraw:', error);
    res.status(500).json({ error: 'Failed to process withdrawal request' });
  }
};

const withdrawFunds = async (req, res) => {
  const { amount } = req.body;
  const userId = req.user.id;

  const t = await sequelize.transaction();
  try {
    const wallet = await Wallet.findOne({
      where: { userId },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!wallet || wallet.balance < amount) {
      await t.rollback();
      return res.status(400).json({ message: 'Insufficient balance' });
    }

    await wallet.decrement({ balance: amount }, { transaction: t });

    const tx = await Transaction.create({
      userId,
      amount,
      type: 'debit',
      status: 'completed',
      description: 'Withdrawal',
      walletType: 'customer'
    }, { transaction: t });

    await t.commit();

    // Notify customer about the withdrawal (fee=0, net=amount for this legacy path)
    try {
      await notifyWithdrawalRequested(userId, amount, 0, amount, 'mpesa');
    } catch (_) { }

    // Notify admins
    try {
      await notifyAdminsWalletEvent(
        '🔔 New Withdrawal Request',
        `A user submitted a withdrawal: KES ${Number(amount).toFixed(2)} (processed immediately via legacy path).`
      );
    } catch (_) { }

    res.json({ message: 'Withdrawal successful', balance: wallet.balance - amount });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Error processing withdrawal' });
  }
};

const buyAirtime = async (req, res) => {
  const { phone, amount } = req.body;
  if (!phone || !amount) return res.status(400).json({ error: "Missing fields" });

  const t = await sequelize.transaction();
  try {
    const userId = req.user.id;
    const wallet = await Wallet.findOne({
      where: { userId },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!wallet || wallet.balance < amount) {
      await t.rollback();
      return res.status(400).json({ error: "Insufficient balance" });
    }

    await wallet.decrement({ balance: amount }, { transaction: t });

    await Transaction.create({
      userId,
      amount,
      type: "debit",
      status: "completed",
      description: `Airtime ${phone}`,
      walletType: 'customer'
    }, { transaction: t });

    await t.commit();
    res.json({ message: "Airtime purchase simulated", balance: wallet.balance - amount });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ error: "Failed to purchase airtime" });
  }
};

const handlePendingBalance = async (userId, amount) => {
  const t = await sequelize.transaction();
  try {
    const wallet = await Wallet.findOne({
      where: { userId },
      transaction: t,
      lock: t.LOCK.UPDATE
    });
    if (!wallet || wallet.pendingBalance < amount) {
      throw new Error('Insufficient pending balance');
    }
    await wallet.decrement({ pendingBalance: amount }, { transaction: t });
    await t.commit();
  } catch (error) {
    await t.rollback();
    throw error;
  }
};

const validatePayoutThreshold = async (role, amount) => {
  const config = await PlatformConfig.findOne({ where: { key: 'finance_settings' } });
  const thresholds = config ? JSON.parse(config.value).minPayout || {} : {};
  const minAmount = thresholds[role] || 0;
  if (amount < minAmount) {
    throw new Error(`Minimum payout for ${role} is ${minAmount}`);
  }
};

// ─────────────────────────────────────────────
// CUSTOMER SELF-DEPOSIT (request + admin confirm)
// ─────────────────────────────────────────────

/**
 * Customer submits a deposit request.
 * They provide amount + optional payment proof URL.
 * Creates a pending Transaction so admin can verify & confirm.
 */
const requestDeposit = async (req, res) => {
  const { amount, paymentProofUrl, paymentReference, paymentMethod } = req.body;
  if (!amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Invalid deposit amount' });
  }

  const t = await sequelize.transaction();
  try {
    const userId = req.user.id;

    // Get or create wallet
    let wallet = await Wallet.findOne({ where: { userId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!wallet) {
      wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction: t });
    }

    const depositAmount = parseFloat(amount);

    // Create a pending deposit transaction (not crediting balance yet)
    const tx = await Transaction.create({
      userId,
      amount: depositAmount,
      type: 'credit',
      status: 'pending_deposit',
      description: `Deposit Request via ${paymentMethod || 'M-Pesa'}${paymentReference ? ` (Ref: ${paymentReference})` : ''}`,
      note: paymentProofUrl ? `Proof: ${paymentProofUrl}` : null,
      metadata: JSON.stringify({
        paymentMethod: paymentMethod || 'mpesa',
        paymentReference: paymentReference || null,
        paymentProofUrl: paymentProofUrl || null,
        requestedAt: new Date().toISOString()
      }),
      walletType: 'customer'
    }, { transaction: t });

    await t.commit();

    // Notify customer that their deposit request was received (multi-channel)
    try {
      await notifyDepositRequested(userId, depositAmount, paymentMethod, paymentReference);
    } catch (_) { }

    // Notify admins about the new deposit request (in-app only)
    try {
      await notifyAdminsWalletEvent(
        '🔔 New Deposit Request',
        `A customer has submitted a deposit request for KES ${depositAmount.toFixed(2)} via ${paymentMethod || 'M-Pesa'}.${paymentReference ? ` Reference: ${paymentReference}.` : ''} Please verify and confirm.`
      );
    } catch (_) { }

    res.json({
      success: true,
      message: 'Deposit request submitted. It will be credited after admin verification.',
      transactionId: tx.id,
      amount: depositAmount
    });
  } catch (error) {
    await t.rollback();
    console.error('[requestDeposit] Error:', error);
    res.status(500).json({ error: 'Failed to submit deposit request' });
  }
};

/**
 * Admin confirms a pending deposit — credits the customer's wallet balance.
 * Accepts optional overrideAmount if the proof shows a different amount than requested.
 */
const confirmDeposit = async (req, res) => {
  const { txId } = req.params;
  const { note, overrideAmount } = req.body;

  const t = await sequelize.transaction();
  try {
    const tx = await Transaction.findByPk(txId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!tx) {
      await t.rollback();
      return res.status(404).json({ error: 'Transaction not found' });
    }
    if (tx.status !== 'pending_deposit') {
      await t.rollback();
      return res.status(400).json({ error: `Cannot confirm — transaction is already "${tx.status}"` });
    }

    const { userId } = tx;
    // Use admin-adjusted amount if provided, otherwise use original requested amount
    const creditAmount = overrideAmount && parseFloat(overrideAmount) > 0
      ? parseFloat(overrideAmount)
      : parseFloat(tx.amount);

    const wasAdjusted = creditAmount !== parseFloat(tx.amount);

    // Credit the actual balance
    let wallet = await Wallet.findOne({ where: { userId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!wallet) {
      wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction: t });
    }

    await wallet.increment({ balance: creditAmount }, { transaction: t });

    const adjustedNote = wasAdjusted
      ? `Amount adjusted by admin from KES ${tx.amount} to KES ${creditAmount}${note ? ` | Note: ${note}` : ''}`
      : (note ? `${tx.note || ''} | Admin note: ${note}` : tx.note);

    await tx.update({
      amount: creditAmount,
      status: 'completed',
      description: tx.description + (wasAdjusted ? ` (Confirmed — amount adjusted to KES ${creditAmount})` : ' (Confirmed)'),
      note: adjustedNote
    }, { transaction: t });

    await t.commit();
    await wallet.reload();

    // Notify customer (multi-channel: in-app + WhatsApp/SMS/Email)
    try {
      await notifyDepositConfirmed(userId, creditAmount, wasAdjusted, tx.amount);
    } catch (notifyErr) {
      console.error('Error sending deposit confirmation notification:', notifyErr.message);
    }

    res.json({
      success: true,
      message: `Deposit of KES ${creditAmount} confirmed and credited to user ${userId}`,
      originalAmount: tx.amount,
      creditedAmount: creditAmount,
      wasAdjusted,
      newBalance: wallet.balance
    });
  } catch (error) {
    await t.rollback();
    console.error('[confirmDeposit] Error:', error);
    res.status(500).json({ error: 'Failed to confirm deposit' });
  }
};

/**
 * Admin rejects a pending deposit.
 */
const rejectDeposit = async (req, res) => {
  const { txId } = req.params;
  const { reason } = req.body;

  const t = await sequelize.transaction();
  try {
    const tx = await Transaction.findByPk(txId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!tx || tx.status !== 'pending_deposit') {
      await t.rollback();
      return res.status(400).json({ error: 'Transaction not found or not in pending_deposit state' });
    }

    await tx.update({
      status: 'cancelled',
      description: tx.description + ' (Rejected)',
      note: reason ? `Rejection reason: ${reason}` : 'Rejected by admin'
    }, { transaction: t });

    await t.commit();

    // Notify customer about deposit rejection (multi-channel)
    try {
      await notifyDepositRejected(tx.userId, tx.amount, reason);
    } catch (notifyErr) {
      console.error('Error sending deposit rejection notification:', notifyErr.message);
    }

    res.json({ success: true, message: 'Deposit request rejected' });
  } catch (error) {
    await t.rollback();
    console.error('[rejectDeposit] Error:', error);
    res.status(500).json({ error: 'Failed to reject deposit' });
  }
};

/**
 * Admin: Get deposit history (completed + cancelled), with optional filters.
 */
const getDepositHistory = async (req, res) => {
  try {
    const { status, search, limit = 50, offset = 0 } = req.query;

    const where = { type: 'credit', walletType: 'customer' };

    // Status filter — if none provided, return everything that isn't pending_deposit
    if (status && status !== 'all') {
      where.status = status;
    } else {
      const { Op } = require('sequelize');
      where.status = { [Op.in]: ['completed', 'cancelled'] };
    }

    const includeClause = [{
      model: User,
      as: 'user',
      attributes: ['id', 'name', 'email', 'phone'],
      ...(search ? {
        where: {
          [require('sequelize').Op.or]: [
            { name: { [require('sequelize').Op.like]: `%${search}%` } },
            { email: { [require('sequelize').Op.like]: `%${search}%` } },
            { phone: { [require('sequelize').Op.like]: `%${search}%` } }
          ]
        },
        required: true
      } : {})
    }];

    const { count, rows } = await Transaction.findAndCountAll({
      where,
      include: includeClause,
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    res.json({
      success: true,
      total: count,
      limit: parseInt(limit),
      offset: parseInt(offset),
      data: rows.map(tx => {
        let meta = {};
        try { meta = JSON.parse(tx.metadata || '{}'); } catch (e) { }
        return {
          id: tx.id,
          userId: tx.userId,
          userName: tx.user?.name || 'Unknown',
          userEmail: tx.user?.email,
          userPhone: tx.user?.phone,
          amount: tx.amount,
          status: tx.status,
          description: tx.description,
          note: tx.note,
          paymentMethod: meta.paymentMethod,
          paymentReference: meta.paymentReference,
          paymentProofUrl: meta.paymentProofUrl,
          requestedAt: meta.requestedAt || tx.createdAt,
          createdAt: tx.createdAt,
          updatedAt: tx.updatedAt
        };
      })
    });
  } catch (error) {
    console.error('[getDepositHistory] Error:', error);
    res.status(500).json({ error: 'Failed to fetch deposit history' });
  }
};

/**
 * Admin: Get all pending deposit requests across all users.
 */
const getPendingDeposits = async (req, res) => {
  try {
    const deposits = await Transaction.findAll({
      where: { status: 'pending_deposit', walletType: 'customer' },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone'] }],
      order: [['createdAt', 'DESC']]
    });

    res.json(deposits.map(tx => {
      let meta = {};
      try { meta = JSON.parse(tx.metadata || '{}'); } catch (e) { }
      return {
        id: tx.id,
        userId: tx.userId,
        userName: tx.user?.name || 'Unknown',
        userEmail: tx.user?.email,
        userPhone: tx.user?.phone,
        amount: tx.amount,
        description: tx.description,
        paymentMethod: meta.paymentMethod,
        paymentReference: meta.paymentReference,
        paymentProofUrl: meta.paymentProofUrl,
        requestedAt: meta.requestedAt || tx.createdAt,
        createdAt: tx.createdAt
      };
    }));
  } catch (error) {
    console.error('[getPendingDeposits] Error:', error);
    res.status(500).json({ error: 'Failed to fetch pending deposits' });
  }
};

/**
 * Customer converts/transfers money generated from earner roles (seller, marketer, delivery_agent)
 * into their Customer Shopping Balance.
 */
const convertEarnings = async (req, res) => {
  try {
    const userId = req.user.id;
    const { sourceRole, amount, note } = req.body;
    if (!sourceRole || !amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid sourceRole and amount are required' });
    }

    const result = await transferEarningsToCustomerWallet(userId, sourceRole, Number(amount), note);
    res.json(result);
  } catch (error) {
    console.error('[convertEarnings] Error:', error);
    res.status(400).json({ error: error.message || 'Failed to convert earnings' });
  }
};

module.exports = {
  getWallet,
  getUserWallet,
  creditWallet,
  withdraw,
  withdrawFunds,
  buyAirtime,
  handlePendingBalance,
  validatePayoutThreshold,
  requestDeposit,
  confirmDeposit,
  rejectDeposit,
  getPendingDeposits,
  getDepositHistory,
  convertEarnings,
  getAdminWithdrawals,
  approveWithdrawal,
  rejectWithdrawal,
  getAdminWithdrawalStats
};
