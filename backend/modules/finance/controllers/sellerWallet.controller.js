const { Wallet, Transaction } = require('../../../database/models.registry');
const { getUserRoleBalances } = require('../../../utils/walletHelpers');

const getSellerWallet = async (req, res) => {
    try {
        const userId = req.user.id;

        // Get isolated role balances to avoid cross-role contamination
        const roleData = await getUserRoleBalances(userId);
        const sellerSummary = roleData.roles['seller'] || { withdrawable: 0, pending: 0, success: 0, credited: 0, debited: 0 };

        // Get transactions with order details
        const transactions = await Transaction.findAll({
            where: { userId, walletType: 'seller' },
            include: [
                {
                    model: require('../../../database/models.registry').Order,
                    as: 'order',
                    attributes: ['id', 'orderNumber', 'status', 'createdAt'],
                    include: [
                        {
                            model: require('../../../database/models.registry').OrderItem,
                            as: 'OrderItems',
                            attributes: ['id', 'name', 'quantity', 'price', 'basePrice', 'total', 'itemType']
                        }
                    ]
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        res.json({
            // Role-isolated balances:
            balance: sellerSummary.withdrawable,
            pendingBalance: sellerSummary.pending,
            successBalance: sellerSummary.success,
            totalEarned: sellerSummary.credited,
            totalWithdrawn: sellerSummary.debited,
            totalAccountBalance: roleData.totalSpendableBalance,
            transactions: transactions.map(tx => {
                const txData = {
                    id: tx.id,
                    amount: tx.amount,
                    type: tx.type,
                    status: tx.status,
                    description: tx.description || tx.note || 'Seller Transaction',
                    createdAt: tx.createdAt,
                    orderId: tx.orderId
                };

                // Add order details if available
                if (tx.order) {
                    txData.orderNumber = tx.order.orderNumber;
                    txData.orderItems = tx.order.OrderItems.map(item => ({
                        name: item.name,
                        quantity: item.quantity,
                        price: item.price,
                        basePrice: item.basePrice || item.price // Fallback to price for old orders
                    }));
                    // Summarize items for the list view
                    txData.itemSummary = txData.orderItems
                        .map(item => `${item.name} x${item.quantity}`)
                        .join(', ');
                }

                return txData;
            })
        });
    } catch (error) {
        console.error('Error fetching seller wallet:', error);
        res.status(500).json({ error: 'Failed to fetch wallet data' });
    }
};

module.exports = {
    getSellerWallet
};
