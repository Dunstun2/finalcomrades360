const { Wallet, Transaction } = require('../../../database/models.registry');
const { getUserRoleBalances } = require('../../../utils/walletHelpers');

const getMarketerWallet = async (req, res) => {
    try {
        const userId = req.user.id;

        // Get isolated role balances to avoid cross-role contamination
        const roleData = await getUserRoleBalances(userId);
        const marketerSummary = roleData.roles['marketer'] || { withdrawable: 0, pending: 0, success: 0, credited: 0, debited: 0 };

        // Get transactions
        const transactions = await Transaction.findAll({
            where: { userId, walletType: 'marketer' },
            order: [['createdAt', 'DESC']]
        });

        // Get min payout threshold for marketers
        let minPayout = 500; // default
        try {
            const { PlatformConfig } = require('../../../database/models.registry');
            const configRecord = await PlatformConfig.findOne({ where: { key: 'finance_settings' } });
            if (configRecord) {
                const dbConfig = typeof configRecord.value === 'string' ? JSON.parse(configRecord.value) : configRecord.value;
                minPayout = (dbConfig.minPayout || {})['marketer'] || 500;
            }
        } catch (e) { /* use default */ }

        res.json({
            balance: marketerSummary.withdrawable,
            pendingBalance: marketerSummary.pending,
            successBalance: marketerSummary.success,
            totalEarned: marketerSummary.credited,
            totalWithdrawn: marketerSummary.debited,
            totalAccountBalance: roleData.totalSpendableBalance,
            minPayout,
            transactions: transactions.map(tx => ({
                id: tx.id,
                amount: tx.amount,
                type: tx.type,
                status: tx.status,
                description: tx.description || tx.note || 'Marketer Transaction',
                createdAt: tx.createdAt
            }))
        });
    } catch (error) {
        console.error('Error fetching marketer wallet:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch wallet data [V3-STALE-CHECK]',
            error: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
};

module.exports = {
    getMarketerWallet
};
