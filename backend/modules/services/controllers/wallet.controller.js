const { Wallet, Transaction } = require('../../../database/models.registry');
const { getUserRoleBalances } = require('../../../utils/walletHelpers');

const getServiceProviderWallet = async (req, res) => {
    try {
        const userId = req.user.id;

        // Get isolated role balances to avoid cross-role contamination
        const roleData = await getUserRoleBalances(userId);
        const serviceSummary = roleData.roles['service_provider'] || { withdrawable: 0, pending: 0, success: 0, credited: 0, debited: 0 };

        // Get transactions
        const transactions = await Transaction.findAll({
            where: { userId, walletType: 'service_provider' },
            order: [['createdAt', 'DESC']]
        });

        res.json({
            balance: serviceSummary.withdrawable,
            pendingBalance: serviceSummary.pending,
            successBalance: serviceSummary.success,
            totalEarned: serviceSummary.credited,
            totalWithdrawn: serviceSummary.debited,
            totalAccountBalance: roleData.totalSpendableBalance,
            transactions: transactions.map(tx => ({
                id: tx.id,
                amount: tx.amount,
                type: tx.type,
                status: tx.status,
                description: tx.description || tx.note || 'Service Provider Transaction',
                createdAt: tx.createdAt
            }))
        });
    } catch (error) {
        console.error('Error fetching service provider wallet:', error);
        res.status(500).json({ error: 'Failed to fetch wallet data' });
    }
};

module.exports = {
    getServiceProviderWallet
};
