const { User, Wallet, Transaction, PlatformConfig, sequelize, Subscription, Plan, Benefit, Feature } = require('../../../database/models.registry');
const { Op } = require('sequelize');
const { getKenyanPhoneVariants } = require('../../../middleware/validators');
const {
  calculateWithdrawalFee,
  DEFAULT_WITHDRAWAL_TIERS,
  getUserRoleBalances,
  transferEarningsToCustomerWallet
} = require('../../../utils/walletHelpers');
const {
  createNotification,
  notifyDepositRequested,
  notifyDepositConfirmed,
  notifyDepositRejected,
  notifyWithdrawalRequested,
  notifyWithdrawalApproved,
  notifyWithdrawalRejected,
  notifyP2PSent,
  notifyP2PReceived,
  notifyWalletAdjusted,
  notifyAdminsWalletEvent
} = require('../../../utils/notificationHelpers');

const buildDateBounds = (startDate, endDate) => {
  const bounds = {};
  if (startDate && String(startDate).trim()) {
    const s = new Date(`${String(startDate).trim()}T00:00:00.000`);
    if (!Number.isNaN(s.getTime())) bounds[Op.gte] = s;
  }
  if (endDate && String(endDate).trim()) {
    const e = new Date(`${String(endDate).trim()}T23:59:59.999`);
    if (!Number.isNaN(e.getTime())) bounds[Op.lte] = e;
  }
  return Object.getOwnPropertySymbols(bounds).length > 0 ? bounds : null;
};

const getCalendarBoundaries = () => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const startOfYear = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  return { startOfToday, startOfMonth, startOfYear };
};

const buildWithdrawalBaseWhere = () => ({
  type: 'debit',
  [Op.or]: [
    { description: { [Op.like]: '%Withdrawal%' } },
    { description: { [Op.like]: '%Payout%' } },
    { note: { [Op.like]: '%withdrawal%' } }
  ]
});

// Admin endpoints for withdrawal management
const getAdminWithdrawals = async (req, res) => {
  try {
    const { status = 'pending', role, search, startDate, endDate, limit = 50, offset = 0 } = req.query;

    const andClauses = [buildWithdrawalBaseWhere()];
    if (status === 'history') {
      andClauses.push({ status: { [Op.in]: ['completed', 'cancelled'] } });
    } else if (status && status !== 'all') {
      andClauses.push({ status });
    }
    if (role && role !== 'all') {
      andClauses.push({ walletType: role });
    }
    const dateBounds = buildDateBounds(startDate, endDate);
    if (dateBounds) {
      andClauses.push({ createdAt: dateBounds });
    }

    const parsedLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);

    if (search && String(search).trim()) {
      const q = String(search).trim();
      const likeTerm = `%${q}%`;
      const [matchingUsers, matchingWallets] = await Promise.all([
        User.findAll({
          where: {
            [Op.or]: [
              { name: { [Op.like]: likeTerm } },
              { email: { [Op.like]: likeTerm } },
              { phone: { [Op.like]: likeTerm } }
            ]
          },
          attributes: ['id'],
          raw: true
        }),
        Wallet.findAll({
          where: { walletCode: { [Op.like]: likeTerm } },
          attributes: ['userId'],
          raw: true
        })
      ]);
      const searchUserIds = [...new Set([...matchingUsers.map(u => u.id), ...matchingWallets.map(w => w.userId)])];
      andClauses.push({
        [Op.or]: [
          ...(searchUserIds.length > 0 ? [{ userId: { [Op.in]: searchUserIds } }] : []),
          { description: { [Op.like]: likeTerm } },
          { note: { [Op.like]: likeTerm } },
          { metadata: { [Op.like]: likeTerm } }
        ]
      });
    }

    const where = { [Op.and]: andClauses };
    const { startOfToday, startOfMonth, startOfYear } = getCalendarBoundaries();
    const baseCompletedWhere = { [Op.and]: [buildWithdrawalBaseWhere(), { status: 'completed' }] };

    const [
      { count, rows },
      filteredRows,
      todayCompletedRows,
      monthCompletedRows,
      yearCompletedRows
    ] = await Promise.all([
      Transaction.findAndCountAll({
        where,
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone'] }],
        order: [['createdAt', 'DESC']],
        limit: parsedLimit,
        offset: parsedOffset
      }),
      Transaction.findAll({ where, attributes: ['amount', 'fee', 'status'], raw: true }),
      Transaction.findAll({
        where: { [Op.and]: [baseCompletedWhere, { createdAt: { [Op.gte]: startOfToday } }] },
        attributes: ['amount', 'fee'], raw: true
      }),
      Transaction.findAll({
        where: { [Op.and]: [baseCompletedWhere, { createdAt: { [Op.gte]: startOfMonth } }] },
        attributes: ['amount', 'fee'], raw: true
      }),
      Transaction.findAll({
        where: { [Op.and]: [baseCompletedWhere, { createdAt: { [Op.gte]: startOfYear } }] },
        attributes: ['amount', 'fee'], raw: true
      })
    ]);

    const sumWithdrawalRows = (list) => list.reduce(
      (acc, r) => {
        const g = Number(r.amount || 0);
        const f = Number(r.fee || 0);
        acc.gross += g;
        acc.fees += f;
        acc.net += Math.max(0, g - f);
        return acc;
      },
      { gross: 0, fees: 0, net: 0 }
    );

    const todayAgg = sumWithdrawalRows(todayCompletedRows);
    const monthAgg = sumWithdrawalRows(monthCompletedRows);
    const yearAgg = sumWithdrawalRows(yearCompletedRows);
    const filteredAgg = sumWithdrawalRows(filteredRows);

    const userIds = [...new Set(rows.map(r => r.userId).filter(Boolean))];
    const wallets = userIds.length
      ? await Wallet.findAll({ where: { userId: { [Op.in]: userIds } }, attributes: ['userId', 'walletCode'], raw: true })
      : [];
    const walletCodeByUser = new Map(wallets.map(w => [w.userId, w.walletCode || null]));

    const formatted = rows.map(tx => {
      let meta = {};
      try { meta = JSON.parse(tx.metadata || '{}'); } catch (e) { }

      return {
        id: tx.id,
        userId: tx.userId,
        walletId: walletCodeByUser.get(tx.userId) || null,
        userName: tx.user?.name || 'Unknown',
        userEmail: tx.user?.email,
        userPhone: tx.user?.phone,
        amount: Number(tx.amount || 0),
        fee: Number(tx.fee || 0),
        netAmount: Math.max(0, Number(tx.amount || 0) - Number(tx.fee || 0)),
        status: tx.status,
        description: tx.description,
        note: tx.note,
        walletType: tx.walletType,
        paymentMethod: meta.method || 'unknown',
        paymentDetails: meta.details,
        isExpress: meta.isExpress || false,
        payoutReference: meta.payoutReference || meta.confirmationReference || null,
        payoutProofUrl: meta.payoutProofUrl || meta.proofUrl || null,
        createdAt: tx.createdAt,
        updatedAt: tx.updatedAt,
        metadata: meta
      };
    });

    res.json({
      success: true,
      total: count,
      limit: parsedLimit,
      offset: parsedOffset,
      periodTotals: {
        today: todayAgg.gross,
        todayFees: todayAgg.fees,
        todayNet: todayAgg.net,
        month: monthAgg.gross,
        monthFees: monthAgg.fees,
        monthNet: monthAgg.net,
        year: yearAgg.gross,
        yearFees: yearAgg.fees,
        yearNet: yearAgg.net,
        filteredTotal: filteredAgg.gross,
        filteredFees: filteredAgg.fees,
        filteredNet: filteredAgg.net,
        filteredCount: filteredRows.length
      },
      data: formatted
    });
  } catch (error) {
    console.error('[getAdminWithdrawals] Error:', error);
    res.status(500).json({ error: 'Failed to fetch withdrawals' });
  }
};

const approveWithdrawal = async (req, res) => {
  const { txId } = req.params;
  const { note, confirmationReference, proofUrl } = req.body;

  const t = await sequelize.transaction();
  try {
    const tx = await Transaction.findByPk(txId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!tx || tx.status !== 'pending') {
      await t.rollback();
      return res.status(400).json({ error: 'Transaction not found or not pending' });
    }

    let meta = {};
    try {
      meta = typeof tx.metadata === 'string' ? JSON.parse(tx.metadata || '{}') : (tx.metadata || {});
    } catch {
      meta = {};
    }
    if (confirmationReference) meta.payoutReference = confirmationReference;
    if (proofUrl) meta.payoutProofUrl = proofUrl;
    if (note) meta.adminNote = note;
    meta.processedAt = new Date().toISOString();
    meta.processedBy = req.user?.id || null;

    await tx.update({
      status: 'completed',
      description: `${tx.description || 'Withdrawal'} (APPROVED)`,
      note: `${tx.note || ''} | Admin note: ${note || ''} | Ref: ${confirmationReference || 'N/A'}`.replace(/^ \| /, ''),
      metadata: JSON.stringify(meta)
    }, { transaction: t });

    // Credit Platform Wallet for the withdrawal fee if applicable
    const feeAmt = Number(tx.fee || 0);
    if (feeAmt > 0) {
      const { PlatformWallet, PlatformTransaction } = require('../../../database/models.registry');
      if (PlatformWallet) {
        const [platformWallet] = await PlatformWallet.findOrCreate({
          where: { id: 1 },
          defaults: { balance: 0, totalEarned: 0, totalWithdrawn: 0 },
          transaction: t,
          lock: t.LOCK.UPDATE
        });
        platformWallet.balance = Number(platformWallet.balance || 0) + feeAmt;
        platformWallet.totalEarned = Number(platformWallet.totalEarned || 0) + feeAmt;
        await platformWallet.save({ transaction: t });

        if (PlatformTransaction) {
          await PlatformTransaction.create({
            walletId: platformWallet.id,
            amount: feeAmt,
            type: 'credit',
            sourceType: 'withdrawal_fee',
            referenceId: String(tx.id),
            description: `Fee for withdrawal TX-${tx.id}`
          }, { transaction: t });
        }
      }
    }

    await t.commit();

    // Notify customer about approval (multi-channel: in-app + WhatsApp/SMS/Email) and admins (dashboard sync)
    try {
      const targetUser = await User.findByPk(tx.userId, { attributes: ['id', 'name'], raw: true });
      await Promise.all([
        notifyWithdrawalApproved(tx.userId, tx.amount, tx.fee || 0, confirmationReference),
        notifyAdminsWalletEvent(
          '✅ Withdrawal Approved',
          `Withdrawal of KES ${Number(tx.amount || 0).toLocaleString('en-KE')} for ${targetUser?.name || `User #${tx.userId}`} was approved${confirmationReference ? ` (Ref: ${confirmationReference})` : ''}.`,
          'success'
        )
      ]);
    } catch (notifyErr) {
      console.error('Error notifying user of withdrawal approval:', notifyErr.message);
    }

    res.json({
      success: true,
      message: 'Withdrawal approved successfully',
      transactionId: txId,
      payoutReference: meta.payoutReference || null,
      payoutProofUrl: meta.payoutProofUrl || null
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

    // Notify customer about rejection (multi-channel: in-app + WhatsApp/SMS/Email) and admins
    try {
      const targetUser = await User.findByPk(tx.userId, { attributes: ['id', 'name'], raw: true });
      await Promise.all([
        notifyWithdrawalRejected(tx.userId, tx.amount, reason),
        notifyAdminsWalletEvent(
          '❌ Withdrawal Rejected — Refunded',
          `Withdrawal of KES ${Number(tx.amount || 0).toLocaleString('en-KE')} for ${targetUser?.name || `User #${tx.userId}`} was rejected and refunded to Main Wallet${reason ? ` (${reason})` : ''}.`,
          'info'
        )
      ]);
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
    const baseWhere = buildWithdrawalBaseWhere();
    const stats = {
      pending: await Transaction.count({ where: { [Op.and]: [baseWhere, { status: 'pending' }] } }),
      completed: await Transaction.count({ where: { [Op.and]: [baseWhere, { status: 'completed' }] } }),
      cancelled: await Transaction.count({ where: { [Op.and]: [baseWhere, { status: 'cancelled' }] } }),
      totalPendingAmount: 0,
      avgProcessingTime: 0
    };

    const pendingTxs = await Transaction.findAll({
      where: { [Op.and]: [baseWhere, { status: 'pending' }] },
      attributes: ['amount']
    });

    stats.totalPendingAmount = pendingTxs.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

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
    const walletCode = await Wallet.ensureWalletCode(roleData.walletRecord);
    const customerSummary = roleData.roles['customer'] || { withdrawable: 0, pending: 0, success: 0, credited: 0, debited: 0 };

    // Get customer-facing transactions
    const transactions = await Transaction.findAll({
      where: { userId, walletType: ['customer', null] }, // null fallback for legacy
      order: [['createdAt', 'DESC']]
    });

    // Calculate total earnings generated across earner roles (seller, marketer, delivery, service_provider, station_manager)
    // Include any role the user holds (so 0-balance held roles still show) plus any role with ledger activity.
    const userRecord = await User.findByPk(userId, { attributes: ['id', 'role', 'roles'], raw: true });
    let rawUserRoles = [];
    if (Array.isArray(userRecord?.roles)) {
      rawUserRoles = userRecord.roles;
    } else if (typeof userRecord?.roles === 'string') {
      try {
        const parsed = JSON.parse(userRecord.roles);
        if (Array.isArray(parsed)) rawUserRoles = parsed;
      } catch {
        rawUserRoles = [];
      }
    }
    const heldRoleSet = new Set(
      [userRecord?.role, ...rawUserRoles]
        .map(r => String(r || '').toLowerCase().trim())
        .filter(Boolean)
    );
    if (heldRoleSet.has('warehouse_manager') || heldRoleSet.has('pickup_station_manager')) {
      heldRoleSet.add('station_manager');
    }

    const earnerRoles = ['seller', 'marketer', 'delivery_agent', 'service_provider', 'station_manager'];
    let totalGeneratedEarnings = 0;
    const generatedBreakdown = {};
    for (const roleKey of earnerRoles) {
      const rData = roleData.roles[roleKey] || { withdrawable: 0, pending: 0, success: 0, credited: 0, debited: 0 };
      const hasActivity = rData.withdrawable > 0 || rData.pending > 0 || rData.success > 0 || rData.credited > 0;
      if (heldRoleSet.has(roleKey) || hasActivity) {
        generatedBreakdown[roleKey] = {
          withdrawable: rData.withdrawable,
          pending: rData.pending,
          success: rData.success || 0,
          totalEarned: rData.credited,
          transferred: rData.debited || 0,
          held: heldRoleSet.has(roleKey)
        };
        totalGeneratedEarnings += rData.withdrawable;
      }
    }

    const pendingWithdrawalRows = await Transaction.findAll({
      where: { userId, type: 'debit', status: 'pending' },
      attributes: ['amount'],
      raw: true
    });
    const pendingWithdrawals = Number(
      pendingWithdrawalRows.reduce((sum, tx) => sum + Number(tx.amount || 0), 0).toFixed(2)
    );
    const pendingWithdrawalsCount = pendingWithdrawalRows.length;

    res.json({
      walletId: walletCode,
      balance: roleData.totalSpendableBalance, // Main Wallet (Customer Shopping & Withdrawal Balance)
      customerBalance: customerSummary.withdrawable,
      totalAccountBalance: roleData.totalSpendableBalance,
      pendingBalance: customerSummary.pending,
      pendingWithdrawals,
      pendingWithdrawalsCount,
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
  const { amount, paymentMethod, paymentDetails, paymentMeta, sourceRole: bodySourceRole } = req.body;
  const userId = req.user.id;
  const numericAmount = Number(amount);

  if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ error: 'Invalid withdrawal amount' });
  }

  // Detect whether this call originates from a role-specific endpoint or targets a role wallet
  const urlPath = `${req.baseUrl || ''}${req.path || ''}`.toLowerCase();
  let inferredRoleWallet = null;
  if (urlPath.includes('/seller/')) inferredRoleWallet = 'seller';
  else if (urlPath.includes('/marketing/')) inferredRoleWallet = 'marketer';
  else if (urlPath.includes('/delivery/')) inferredRoleWallet = 'delivery_agent';
  else if (urlPath.includes('/services/')) inferredRoleWallet = 'service_provider';
  else if (urlPath.includes('/station-manager/')) inferredRoleWallet = 'station_manager';

  const normalizedSourceRole = bodySourceRole && bodySourceRole !== 'customer' ? bodySourceRole : inferredRoleWallet;
  const isTransferToMainWallet = paymentMethod === 'customer_wallet';

  // Role-based wallets CANNOT withdraw externally — only transfer to Main (Customer) Wallet
  if (normalizedSourceRole && !isTransferToMainWallet) {
    return res.status(400).json({
      error: 'Direct withdrawals from role wallets are disabled. Please transfer your earnings to your Main (Customer) Wallet first, then withdraw from there.'
    });
  }

  if (isTransferToMainWallet) {
    const fallbackRole = normalizedSourceRole || (
      ['seller', 'marketer', 'delivery_agent', 'service_provider', 'station_manager'].includes(req.user.role)
        ? req.user.role
        : null
    );
    if (!fallbackRole) {
      return res.status(400).json({ error: 'Valid sourceRole is required to transfer earnings to your Main Wallet.' });
    }
    try {
      const result = await transferEarningsToCustomerWallet(userId, fallbackRole, numericAmount);
      return res.json({
        success: true,
        message: result.message,
        balance: result.newBalance,
        fee: 0,
        netAmount: numericAmount
      });
    } catch (transferErr) {
      return res.status(400).json({ error: transferErr.message || 'Failed to transfer earnings to Main Wallet.' });
    }
  }

  // External withdrawals (M-Pesa / Paybill / Bank) operate strictly on the Main (Customer) Wallet
  const t = await sequelize.transaction();
  try {
    // 0. Check User Status
    const user = await User.findByPk(userId, { transaction: t });
    if (!user) {
      await t.rollback();
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.isDeactivated) {
      await t.rollback();
      return res.status(403).json({ error: 'Your account is deactivated. Withdrawals are disabled.' });
    }

    // 1. Get Main Wallet with LOCK
    let wallet = await Wallet.findOne({
      where: { userId },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!wallet) {
      wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction: t });
    }

    const availableMainBalance = Number(wallet.balance || 0);
    if (availableMainBalance < numericAmount) {
      await t.rollback();
      return res.status(400).json({
        error: `Insufficient Main Wallet balance. Available: KES ${availableMainBalance.toLocaleString()}`
      });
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

    // 3. Validate Minimum Payout Threshold for Main Wallet
    const thresholds = financeSettings.minPayout || {};
    const minAmount = thresholds.customer || 100;
    if (numericAmount < minAmount) {
      await t.rollback();
      return res.status(400).json({
        error: `Minimum withdrawal amount from Main Wallet is KES ${minAmount}`
      });
    }

    // 4. Calculate Fee
    const fee = calculateWithdrawalFee(numericAmount, financeSettings);
    const netAmount = Math.max(0, numericAmount - fee);

    // 5. Check express_payout subscription benefit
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
      userName: user.name,
      role: 'customer',
      requestedAmount: numericAmount,
      withdrawalFee: fee,
      netAmountToPay: netAmount,
      isExpress: isExpress,
      ...(paymentMeta || {})
    };

    // 7. Execute Main Wallet Withdrawal
    const nextMainBalance = Math.max(0, Number((availableMainBalance - numericAmount).toFixed(2)));
    await wallet.update({ balance: nextMainBalance }, { transaction: t });

    const tx = await Transaction.create({
      userId,
      amount: numericAmount,
      type: 'debit',
      status: 'pending',
      description: `${isExpress ? '[EXPRESS] ' : ''}Withdrawal Request (${paymentMethod === 'bank' ? 'Bank Transfer' : 'M-Pesa'})`,
      note: `${isExpress ? '⭐️ EXPRESS PAYOUT ⭐️ ' : ''}Main Wallet withdrawal of KES ${numericAmount}. Fee: KES ${fee}. Net to Pay: KES ${netAmount}.`,
      metadata: JSON.stringify(metaObj),
      fee: fee,
      walletType: 'customer'
    }, { transaction: t });

    await t.commit();

    // Notify customer about withdrawal request (multi-channel: in-app + WhatsApp/SMS/Email)
    try {
      await notifyWithdrawalRequested(userId, numericAmount, fee, netAmount, paymentMethod);
    } catch (notifyErr) {
      console.error('Error sending withdrawal notification to customer:', notifyErr.message);
    }

    // Notify admins about new withdrawal request (in-app only)
    try {
      const paymentMethodLabel = paymentMethod === 'bank' ? 'Bank Transfer' : 'M-Pesa';
      await notifyAdminsWalletEvent(
        '🔔 New Withdrawal Request',
        `${user.name} (Main Wallet) submitted a ${paymentMethodLabel} withdrawal: KES ${numericAmount.toFixed(2)} | Fee: KES ${Number(fee).toFixed(2)} | Net: KES ${Number(netAmount).toFixed(2)}`
      );
    } catch (adminNotifyErr) {
      console.error('Error sending withdrawal notification to admins:', adminNotifyErr.message);
    }

    res.json({
      success: true,
      message: 'Withdrawal request submitted successfully',
      balance: nextMainBalance,
      totalAccountBalance: nextMainBalance,
      fee,
      netAmount,
      transactionId: tx.id
    });

  } catch (error) {
    if (!t.finished) await t.rollback();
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
    const { status, search, startDate, endDate, limit = 50, offset = 0 } = req.query;

    const andClauses = [{ type: 'credit', walletType: 'customer' }];

    if (status && status !== 'all') {
      andClauses.push({ status });
    } else {
      andClauses.push({ status: { [Op.in]: ['completed', 'cancelled'] } });
    }

    const dateBounds = buildDateBounds(startDate, endDate);
    if (dateBounds) {
      andClauses.push({ createdAt: dateBounds });
    }

    if (search && String(search).trim()) {
      const likeTerm = `%${String(search).trim()}%`;
      const [matchingUsers, matchingWallets] = await Promise.all([
        User.findAll({
          where: {
            [Op.or]: [
              { name: { [Op.like]: likeTerm } },
              { email: { [Op.like]: likeTerm } },
              { phone: { [Op.like]: likeTerm } }
            ]
          },
          attributes: ['id'],
          raw: true
        }),
        Wallet.findAll({
          where: { walletCode: { [Op.like]: likeTerm } },
          attributes: ['userId'],
          raw: true
        })
      ]);
      const searchUserIds = [...new Set([...matchingUsers.map(u => u.id), ...matchingWallets.map(w => w.userId)])];
      andClauses.push({
        [Op.or]: [
          ...(searchUserIds.length > 0 ? [{ userId: { [Op.in]: searchUserIds } }] : []),
          { description: { [Op.like]: likeTerm } },
          { note: { [Op.like]: likeTerm } },
          { metadata: { [Op.like]: likeTerm } }
        ]
      });
    }

    const where = { [Op.and]: andClauses };
    const parsedLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);
    const { startOfToday, startOfMonth, startOfYear } = getCalendarBoundaries();
    const confirmedBaseWhere = { type: 'credit', walletType: 'customer', status: 'completed' };

    const [
      { count, rows },
      filteredRows,
      todayTotalRaw,
      monthTotalRaw,
      yearTotalRaw
    ] = await Promise.all([
      Transaction.findAndCountAll({
        where,
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone'] }],
        order: [['createdAt', 'DESC']],
        limit: parsedLimit,
        offset: parsedOffset
      }),
      Transaction.findAll({ where, attributes: ['amount', 'status'], raw: true }),
      Transaction.sum('amount', { where: { ...confirmedBaseWhere, createdAt: { [Op.gte]: startOfToday } } }),
      Transaction.sum('amount', { where: { ...confirmedBaseWhere, createdAt: { [Op.gte]: startOfMonth } } }),
      Transaction.sum('amount', { where: { ...confirmedBaseWhere, createdAt: { [Op.gte]: startOfYear } } })
    ]);

    const filteredConfirmed = filteredRows
      .filter(r => r.status === 'completed')
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const filteredTotal = filteredRows.reduce((sum, r) => sum + Number(r.amount || 0), 0);

    res.json({
      success: true,
      total: count,
      limit: parsedLimit,
      offset: parsedOffset,
      periodTotals: {
        today: Number(todayTotalRaw || 0),
        month: Number(monthTotalRaw || 0),
        year: Number(yearTotalRaw || 0),
        filteredTotal,
        filteredConfirmed,
        filteredCount: filteredRows.length
      },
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

const parseWalletCodeInput = (identifier = '') => {
  const cleaned = String(identifier || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Stored auto-generated 8-10 char alphanumeric Wallet ID containing at least one letter and one digit
  if (/^[A-Z0-9]{8,10}$/.test(cleaned) && /[A-Z]/.test(cleaned) && /\d/.test(cleaned)) {
    return cleaned;
  }
  return null;
};

const sanitizeVisiblePhone = (phone) => {
  if (!phone) return null;
  const s = String(phone).trim();
  if (!s || s.startsWith('nophone_') || s.startsWith('placeholder-')) return null;
  return s;
};

// Helper to find an active user by Wallet ID (8-10 char alphanumeric), email, or phone
const findRecipientByIdentifier = async (identifier, transaction = null) => {
  const raw = String(identifier || '').trim();
  if (!raw) return null;

  const walletCode = parseWalletCodeInput(raw);
  if (walletCode) {
    const targetWallet = await Wallet.findOne({
      where: { walletCode },
      attributes: ['id', 'userId', 'walletCode'],
      ...(transaction ? { transaction } : {})
    });
    if (!targetWallet) return null;
    return User.findByPk(targetWallet.userId, {
      attributes: ['id', 'name', 'email', 'phone', 'isDeactivated'],
      ...(transaction ? { transaction } : {})
    });
  }

  const where = raw.includes('@')
    ? { email: raw.toLowerCase() }
    : { phone: { [Op.in]: getKenyanPhoneVariants(raw) } };

  return User.findOne({
    where,
    attributes: ['id', 'name', 'email', 'phone', 'isDeactivated'],
    ...(transaction ? { transaction } : {})
  });
};

const maskPhone = (phone = '') => {
  const s = sanitizeVisiblePhone(phone);
  if (!s) return null;
  if (s.length <= 6) return s;
  return `${s.slice(0, 4)}***${s.slice(-3)}`;
};

const maskEmail = (email = '') => {
  const [local, domain] = String(email || '').split('@');
  if (!domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
};

/**
 * Customer looks up another wallet by Wallet ID, email, or phone before sending funds.
 */
const lookupP2PRecipient = async (req, res) => {
  try {
    const identifier = req.query.identifier;
    if (!identifier || !String(identifier).trim()) {
      return res.status(400).json({ error: 'Enter recipient Wallet ID, email, or phone number' });
    }

    const recipient = await findRecipientByIdentifier(identifier);
    if (!recipient) {
      return res.status(404).json({ error: 'No customer wallet found matching that Wallet ID, email, or phone' });
    }

    if (Number(recipient.id) === Number(req.user.id)) {
      return res.status(400).json({ error: 'You cannot send money to your own wallet' });
    }

    if (recipient.isDeactivated) {
      return res.status(400).json({ error: 'Recipient account is currently unavailable to receive transfers' });
    }

    let recipientWallet = await Wallet.findOne({ where: { userId: recipient.id }, attributes: ['id', 'walletCode'] });
    if (!recipientWallet) {
      recipientWallet = await Wallet.create({ userId: recipient.id, balance: 0, pendingBalance: 0, successBalance: 0 });
    }
    const walletCode = await Wallet.ensureWalletCode(recipientWallet);

    const visiblePhone = sanitizeVisiblePhone(recipient.phone);
    res.json({
      success: true,
      recipient: {
        id: recipient.id,
        walletId: walletCode,
        name: recipient.name,
        phone: visiblePhone,
        email: recipient.email || null,
        maskedPhone: visiblePhone ? maskPhone(visiblePhone) : null,
        maskedEmail: recipient.email ? maskEmail(recipient.email) : null
      }
    });
  } catch (error) {
    console.error('[lookupP2PRecipient] Error:', error);
    res.status(500).json({ error: 'Failed to look up receiving wallet' });
  }
};

/**
 * Zero-fee customer-to-customer Main Wallet transfer.
 * Customer A transfers `amount` from their Wallet.balance to Customer B's Wallet.balance.
 */
const transferToCustomer = async (req, res) => {
  const senderId = req.user.id;
  const { recipientId, recipientIdentifier, amount, note } = req.body;
  const transferAmount = Number(Number(amount).toFixed(2));

  if (!Number.isFinite(transferAmount) || transferAmount < 10) {
    return res.status(400).json({ error: 'Minimum customer-to-customer transfer amount is KES 10' });
  }

  const cleanNote = note ? String(note).trim().slice(0, 140) : '';

  const t = await sequelize.transaction();
  try {
    const sender = await User.findByPk(senderId, {
      attributes: ['id', 'name', 'email', 'phone', 'isDeactivated'],
      transaction: t
    });

    if (!sender || sender.isDeactivated) {
      await t.rollback();
      return res.status(403).json({ error: 'Your account is not eligible to send wallet transfers' });
    }

    const recipient = recipientId
      ? await User.findByPk(recipientId, {
          attributes: ['id', 'name', 'email', 'phone', 'isDeactivated'],
          transaction: t
        })
      : await findRecipientByIdentifier(recipientIdentifier, t);

    if (!recipient) {
      await t.rollback();
      return res.status(404).json({ error: 'Recipient customer account not found' });
    }

    if (Number(recipient.id) === Number(senderId)) {
      await t.rollback();
      return res.status(400).json({ error: 'You cannot transfer money to yourself' });
    }

    if (recipient.isDeactivated) {
      await t.rollback();
      return res.status(400).json({ error: 'Recipient account is deactivated' });
    }

    // Lock wallets in deterministic userId order to avoid SQL deadlocks
    const orderedIds = [Number(senderId), Number(recipient.id)].sort((a, b) => a - b);
    const walletMap = new Map();
    for (const uid of orderedIds) {
      let w = await Wallet.findOne({ where: { userId: uid }, transaction: t, lock: t.LOCK.UPDATE });
      if (!w) {
        w = await Wallet.create({ userId: uid, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction: t });
      }
      walletMap.set(uid, w);
    }

    const senderWallet = walletMap.get(Number(senderId));
    const recipientWallet = walletMap.get(Number(recipient.id));

    const senderAvailable = Number(senderWallet.balance || 0);
    if (senderAvailable < transferAmount) {
      await t.rollback();
      return res.status(400).json({
        error: `Insufficient Main Wallet balance. Available: KES ${senderAvailable.toLocaleString()}`
      });
    }

    await senderWallet.decrement({ balance: transferAmount }, { transaction: t });
    await recipientWallet.increment({ balance: transferAmount }, { transaction: t });
    await senderWallet.reload({ transaction: t });
    await recipientWallet.reload({ transaction: t });

    const txRef = `P2P-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const noteSuffix = cleanNote ? ` — ${cleanNote}` : '';

    const debitTx = await Transaction.create({
      userId: senderId,
      amount: transferAmount,
      type: 'debit',
      status: 'completed',
      fee: 0,
      walletType: 'customer',
      description: `Sent to ${recipient.name}${noteSuffix}`,
      note: `Zero-fee wallet transfer (${txRef}) to ${recipient.name}`,
      metadata: JSON.stringify({
        transferType: 'p2p',
        direction: 'out',
        reference: txRef,
        fee: 0,
        recipientId: recipient.id,
        recipientName: recipient.name,
        note: cleanNote || null
      })
    }, { transaction: t });

    const creditTx = await Transaction.create({
      userId: recipient.id,
      amount: transferAmount,
      type: 'credit',
      status: 'completed',
      fee: 0,
      walletType: 'customer',
      description: `Received from ${sender.name}${noteSuffix}`,
      note: `Zero-fee wallet transfer (${txRef}) from ${sender.name}`,
      metadata: JSON.stringify({
        transferType: 'p2p',
        direction: 'in',
        reference: txRef,
        fee: 0,
        senderId: sender.id,
        senderName: sender.name,
        note: cleanNote || null
      })
    }, { transaction: t });

    await t.commit();

    // Non-blocking multi-channel notifications for sender, recipient, and admins
    try {
      await Promise.all([
        notifyP2PSent(sender, recipient, transferAmount, Number(senderWallet.balance || 0), txRef, cleanNote),
        notifyP2PReceived(recipient, sender, transferAmount, Number(recipientWallet.balance || 0), txRef, cleanNote),
        notifyAdminsWalletEvent(
          '💸 P2P Wallet Transfer',
          `${sender.name} sent KES ${transferAmount.toLocaleString('en-KE')} to ${recipient.name} (0 fee · Ref: ${txRef}).`,
          'info'
        )
      ]);
    } catch (notifyErr) {
      console.warn('[transferToCustomer] Notification failed:', notifyErr.message);
    }

    try {
      const { getIO } = require('../../../realtime/socket');
      const io = getIO();
      if (io) {
        io.to(`user:${senderId}`).emit('realtime:update', { scope: 'wallet', action: 'p2p_sent', amount: transferAmount, reference: txRef });
        io.to(`user:${recipient.id}`).emit('realtime:update', { scope: 'wallet', action: 'p2p_received', amount: transferAmount, reference: txRef });
      }
    } catch (_) { }

    console.log(`💸 [P2P Transfer] ${txRef}: User ${senderId} -> User ${recipient.id} | KES ${transferAmount} (0 fee)`);

    return res.json({
      success: true,
      message: `Successfully sent KES ${transferAmount.toLocaleString()} to ${recipient.name} (0 fee).`,
      reference: txRef,
      fee: 0,
      balance: senderWallet.balance,
      recipient: {
        id: recipient.id,
        name: recipient.name
      },
      debitTransactionId: debitTx.id,
      creditTransactionId: creditTx.id
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    console.error('[transferToCustomer] Error:', error);
    res.status(500).json({ error: 'Failed to transfer funds to customer' });
  }
};

// ─── Admin Wallet Management ─────────────────────────────────────────────────

const ADMIN_EARNER_ROLES = ['seller', 'marketer', 'delivery_agent', 'station_manager', 'service_provider'];

/**
 * List all user wallets (Main Wallet + role earnings summary + Wallet ID) for Admin Wallet Management.
 */
const getAdminWallets = async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const offset = (page - 1) * limit;

    let userWhere = {};
    if (search) {
      const likeTerm = `%${search}%`;
      const codeMatches = await Wallet.findAll({
        where: { walletCode: { [Op.like]: likeTerm } },
        attributes: ['userId'],
        raw: true
      });
      const codeUserIds = codeMatches.map(w => w.userId).filter(Boolean);
      const orClauses = [
        { name: { [Op.like]: likeTerm } },
        { email: { [Op.like]: likeTerm } },
        { phone: { [Op.like]: likeTerm } }
      ];
      if (codeUserIds.length > 0) {
        orClauses.push({ id: { [Op.in]: codeUserIds } });
      }
      userWhere = { [Op.or]: orClauses };
    }

    const [
      { count, rows: users },
      totalWallets,
      totalMainBalanceRaw,
      totalPendingDepositsRaw,
      pendingDepositsCount,
      totalPendingWithdrawalsRaw,
      pendingWithdrawalsCount
    ] = await Promise.all([
      User.findAndCountAll({
        where: userWhere,
        attributes: ['id', 'name', 'email', 'phone', 'role', 'roles', 'createdAt'],
        order: [['id', 'ASC']],
        limit,
        offset,
        raw: true
      }),
      Wallet.count(),
      Wallet.sum('balance'),
      Transaction.sum('amount', { where: { status: 'pending_deposit', walletType: 'customer' } }),
      Transaction.count({ where: { status: 'pending_deposit', walletType: 'customer' } }),
      Transaction.sum('amount', { where: { [Op.and]: [buildWithdrawalBaseWhere(), { status: 'pending' }] } }),
      Transaction.count({ where: { [Op.and]: [buildWithdrawalBaseWhere(), { status: 'pending' }] } })
    ]);

    const pageUserIds = users.map(u => u.id);
    const existingWallets = pageUserIds.length
      ? await Wallet.findAll({ where: { userId: { [Op.in]: pageUserIds } } })
      : [];
    const walletByUserId = new Map(existingWallets.map(w => [w.userId, w]));

    const pendingDepositRows = pageUserIds.length
      ? await Transaction.findAll({
          where: { userId: { [Op.in]: pageUserIds }, status: 'pending_deposit', walletType: 'customer' },
          attributes: ['userId', [sequelize.fn('SUM', sequelize.col('amount')), 'total']],
          group: ['userId'],
          raw: true
        })
      : [];
    const pendingDepositByUser = new Map(pendingDepositRows.map(r => [r.userId, Number(r.total || 0)]));

    const roleTxRows = pageUserIds.length
      ? await Transaction.findAll({
          where: {
            userId: { [Op.in]: pageUserIds },
            walletType: { [Op.in]: ADMIN_EARNER_ROLES },
            status: { [Op.in]: ['completed', 'pending', 'verified'] }
          },
          attributes: [
            'userId',
            'walletType',
            'type',
            'status',
            [sequelize.fn('SUM', sequelize.col('amount')), 'total']
          ],
          group: ['userId', 'walletType', 'type', 'status'],
          raw: true
        })
      : [];

    const roleBalancesByUser = new Map();
    for (const r of roleTxRows) {
      if (!roleBalancesByUser.has(r.userId)) {
        roleBalancesByUser.set(r.userId, {});
      }
      const userRolesMap = roleBalancesByUser.get(r.userId);
      if (!userRolesMap[r.walletType]) userRolesMap[r.walletType] = 0;
      const amt = Number(r.total || 0);
      if (r.type === 'credit' && (r.status === 'completed' || r.status === 'verified')) {
        userRolesMap[r.walletType] += amt;
      } else if (r.type === 'debit' && (r.status === 'completed' || r.status === 'pending')) {
        userRolesMap[r.walletType] -= amt;
      }
    }

    const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

    const items = await Promise.all(users.map(async (u) => {
      let w = walletByUserId.get(u.id);
      if (!w) {
        w = await Wallet.create({ userId: u.id, balance: 0, pendingBalance: 0, successBalance: 0 });
      }
      const walletCode = await Wallet.ensureWalletCode(w);
      const roleBreakdown = {};
      let roleEarningsTotal = 0;
      const rawMap = roleBalancesByUser.get(u.id) || {};
      for (const rKey of ADMIN_EARNER_ROLES) {
        const val = round2(Math.max(0, Number(rawMap[rKey] || 0)));
        if (val > 0) {
          roleBreakdown[rKey] = val;
          roleEarningsTotal = round2(roleEarningsTotal + val);
        }
      }

      let parsedRoles = Array.isArray(u.roles) ? u.roles : [];
      if (!parsedRoles.length && typeof u.roles === 'string') {
        try { parsedRoles = JSON.parse(u.roles); } catch { parsedRoles = []; }
      }

      return {
        userId: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        roles: parsedRoles,
        walletId: walletCode,
        mainBalance: round2(w.balance || 0),
        pendingDeposits: round2(pendingDepositByUser.get(u.id) || 0),
        roleEarningsTotal: round2(roleEarningsTotal),
        roleBreakdown,
        updatedAt: w.updatedAt
      };
    }));

    res.json({
      success: true,
      summary: {
        totalWallets,
        totalMainBalance: round2(totalMainBalanceRaw || 0),
        totalPendingDeposits: round2(totalPendingDepositsRaw || 0),
        pendingDepositsCount,
        totalPendingWithdrawals: round2(totalPendingWithdrawalsRaw || 0),
        pendingWithdrawalsCount
      },
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(count / limit))
      },
      wallets: items
    });
  } catch (error) {
    console.error('[getAdminWallets] Error:', error);
    res.status(500).json({ error: 'Failed to load user wallets' });
  }
};

/**
 * Inspect a single user's Main Wallet, Wallet ID, role balances, and recent ledger transactions.
 */
const getAdminWalletDetails = async (req, res) => {
  try {
    const targetUserId = parseInt(req.params.userId, 10);
    if (!targetUserId) {
      return res.status(400).json({ error: 'Valid userId is required' });
    }

    const user = await User.findByPk(targetUserId, {
      attributes: ['id', 'name', 'email', 'phone', 'role', 'roles', 'createdAt'],
      raw: true
    });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const roleData = await getUserRoleBalances(targetUserId);
    const walletCode = await Wallet.ensureWalletCode(roleData.walletRecord);
    const pendingDepositsRaw = await Transaction.sum('amount', {
      where: { userId: targetUserId, status: 'pending_deposit', walletType: 'customer' }
    });

    const txWhere = { userId: targetUserId };
    if (req.query.walletType && req.query.walletType !== 'all') {
      txWhere.walletType = req.query.walletType;
    }
    if (req.query.status && req.query.status !== 'all') {
      txWhere.status = req.query.status;
    }

    const transactions = await Transaction.findAll({
      where: txWhere,
      order: [['createdAt', 'DESC']],
      limit: 100,
      raw: true
    });

    res.json({
      success: true,
      user,
      walletId: walletCode,
      mainBalance: Math.round((Number(roleData.walletRecord.balance || 0)) * 100) / 100,
      pendingDeposits: Math.round((Number(pendingDepositsRaw || 0)) * 100) / 100,
      roleBalances: roleData.roles,
      transactions
    });
  } catch (error) {
    console.error('[getAdminWalletDetails] Error:', error);
    res.status(500).json({ error: 'Failed to load wallet details' });
  }
};

/**
 * Admin credit or debit adjustment on a user's Main Wallet with audit trail and notification.
 */
const adminAdjustWallet = async (req, res) => {
  const targetUserId = parseInt(req.params.userId, 10);
  const { type, amount, reason } = req.body;
  const numericAmount = Number(amount);

  if (!targetUserId) {
    return res.status(400).json({ error: 'Valid userId is required' });
  }
  if (!['credit', 'debit'].includes(type)) {
    return res.status(400).json({ error: "Adjustment type must be 'credit' or 'debit'" });
  }
  if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ error: 'Valid positive amount is required' });
  }
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    return res.status(400).json({ error: 'A clear reason is required for wallet adjustments' });
  }

  const t = await sequelize.transaction();
  try {
    const user = await User.findByPk(targetUserId, { attributes: ['id', 'name', 'email'], transaction: t });
    if (!user) {
      await t.rollback();
      return res.status(404).json({ error: 'User not found' });
    }

    let wallet = await Wallet.findOne({ where: { userId: targetUserId }, transaction: t, lock: t.LOCK.UPDATE });
    if (!wallet) {
      wallet = await Wallet.create({ userId: targetUserId, balance: 0, pendingBalance: 0, successBalance: 0 }, { transaction: t });
    }
    const walletCode = await Wallet.ensureWalletCode(wallet, t);

    const currentBalance = Number(wallet.balance || 0);
    if (type === 'debit' && currentBalance < numericAmount) {
      await t.rollback();
      return res.status(400).json({
        error: `Insufficient Main Wallet balance. Available: KES ${currentBalance.toLocaleString()}`
      });
    }

    if (type === 'credit') {
      await wallet.increment({ balance: numericAmount }, { transaction: t });
    } else {
      await wallet.decrement({ balance: numericAmount }, { transaction: t });
    }
    await wallet.reload({ transaction: t });

    const tx = await Transaction.create({
      userId: targetUserId,
      amount: numericAmount,
      type,
      status: 'completed',
      walletType: 'customer',
      description: `Admin Wallet ${type === 'credit' ? 'Credit' : 'Debit'}: ${cleanReason}`,
      note: cleanReason,
      metadata: JSON.stringify({
        isAdminAdjustment: true,
        adjustedBy: req.user.id,
        adjustedByEmail: req.user.email,
        reason: cleanReason,
        previousBalance: currentBalance,
        newBalance: Number(wallet.balance || 0)
      })
    }, { transaction: t });

    await t.commit();

    try {
      const newBal = Number(wallet.balance || 0);
      await Promise.all([
        notifyWalletAdjusted(targetUserId, type, numericAmount, walletCode, cleanReason, newBal),
        notifyAdminsWalletEvent(
          type === 'credit' ? '💰 Wallet Credited by Admin' : '⚠️ Wallet Debited by Admin',
          `Admin ${req.user?.email || `#${req.user?.id}`} ${type}ed KES ${numericAmount.toLocaleString('en-KE')} on ${user.name}'s wallet (${walletCode}). Reason: ${cleanReason}. New balance: KES ${newBal.toLocaleString('en-KE')}.`,
          type === 'credit' ? 'info' : 'warning'
        )
      ]);
    } catch (notifyErr) {
      console.warn('[adminAdjustWallet] Notification failed:', notifyErr.message);
    }

    res.json({
      success: true,
      message: `Wallet ${type === 'credit' ? 'credited' : 'debited'} successfully`,
      walletId: walletCode,
      mainBalance: Number(wallet.balance || 0),
      transaction: tx
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    console.error('[adminAdjustWallet] Error:', error);
    res.status(500).json({ error: 'Failed to adjust wallet balance' });
  }
};

const parseFinanceSettings = (configRecord) => {
  if (!configRecord) return {};
  try {
    return typeof configRecord.value === 'string'
      ? JSON.parse(configRecord.value || '{}')
      : (configRecord.value || {});
  } catch {
    return {};
  }
};

/**
 * Get current withdrawal fee ranges and minimum withdrawal threshold.
 */
const getWithdrawalFeeTiers = async (req, res) => {
  try {
    const configRecord = await PlatformConfig.findOne({ where: { key: 'finance_settings' } });
    const settings = parseFinanceSettings(configRecord);
    const tiers = Array.isArray(settings.withdrawalTiers) && settings.withdrawalTiers.length > 0
      ? settings.withdrawalTiers
      : DEFAULT_WITHDRAWAL_TIERS;

    const minWithdrawal = Number(settings.minPayout?.customer || 100);
    res.json({
      success: true,
      withdrawalTiers: tiers,
      minWithdrawal,
      isDefault: !Array.isArray(settings.withdrawalTiers) || settings.withdrawalTiers.length === 0
    });
  } catch (error) {
    console.error('[getWithdrawalFeeTiers] Error:', error);
    res.status(500).json({ error: 'Failed to load withdrawal fee ranges' });
  }
};

/**
 * Admin endpoint to save withdrawal fee ranges and minimum withdrawal threshold.
 */
const updateWithdrawalFeeTiers = async (req, res) => {
  try {
    const { withdrawalTiers, minWithdrawal } = req.body;
    if (!Array.isArray(withdrawalTiers) || withdrawalTiers.length === 0) {
      return res.status(400).json({ error: 'At least one withdrawal fee range is required' });
    }

    const sanitizedTiers = [];
    for (let i = 0; i < withdrawalTiers.length; i++) {
      const row = withdrawalTiers[i] || {};
      const min = Number(row.min);
      const hasMax = row.max !== null && row.max !== undefined && row.max !== '' && Number(row.max) > 0;
      const max = hasMax ? Number(row.max) : null;
      const feeType = row.feeType === 'percent' ? 'percent' : 'flat';
      const fee = feeType === 'flat' ? Number(row.fee || 0) : 0;
      const feePercent = feeType === 'percent' ? Number(row.feePercent || 0) : 0;

      if (!Number.isFinite(min) || min < 0) {
        return res.status(400).json({ error: `Range #${i + 1}: Min amount must be 0 or greater` });
      }
      if (max !== null && (!Number.isFinite(max) || max < min)) {
        return res.status(400).json({ error: `Range #${i + 1}: Max amount must be greater than or equal to Min amount` });
      }
      if (feeType === 'flat' && (!Number.isFinite(fee) || fee < 0)) {
        return res.status(400).json({ error: `Range #${i + 1}: Fee must be 0 or greater` });
      }
      if (feeType === 'percent' && (!Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100)) {
        return res.status(400).json({ error: `Range #${i + 1}: Percentage fee must be between 0 and 100` });
      }

      sanitizedTiers.push({ min, max, feeType, fee, feePercent });
    }

    sanitizedTiers.sort((a, b) => a.min - b.min);

    const parsedMinWithdrawal = minWithdrawal !== undefined && minWithdrawal !== null && minWithdrawal !== ''
      ? Math.max(10, Number(minWithdrawal))
      : null;

    let configRecord = await PlatformConfig.findOne({ where: { key: 'finance_settings' } });
    const currentSettings = parseFinanceSettings(configRecord);
    const updatedSettings = {
      ...currentSettings,
      minPayout: {
        ...(currentSettings.minPayout || {}),
        ...(parsedMinWithdrawal !== null && Number.isFinite(parsedMinWithdrawal) ? { customer: parsedMinWithdrawal } : {})
      },
      withdrawalTiers: sanitizedTiers
    };

    if (configRecord) {
      await configRecord.update({ value: JSON.stringify(updatedSettings) });
    } else {
      configRecord = await PlatformConfig.create({
        key: 'finance_settings',
        value: JSON.stringify(updatedSettings)
      });
    }

    res.json({
      success: true,
      message: 'Withdrawal fee ranges updated successfully',
      withdrawalTiers: sanitizedTiers,
      minWithdrawal: Number(updatedSettings.minPayout?.customer || 100)
    });
  } catch (error) {
    console.error('[updateWithdrawalFeeTiers] Error:', error);
    res.status(500).json({ error: 'Failed to save withdrawal fee ranges' });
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
  lookupP2PRecipient,
  transferToCustomer,
  getAdminWithdrawals,
  approveWithdrawal,
  rejectWithdrawal,
  getAdminWithdrawalStats,
  getAdminWallets,
  getAdminWalletDetails,
  adminAdjustWallet,
  getWithdrawalFeeTiers,
  updateWithdrawalFeeTiers
};
