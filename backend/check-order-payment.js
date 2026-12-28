const { Order, Transaction, Wallet, User } = require('./database/models.registry');

async function checkOrderPayment() {
    try {
        // Get the specific order
        const orderNumber = 'ORD-1798474117661-654';
        
        const order = await Order.findOne({
            where: { orderNumber },
            include: [
                { model: User, as: 'customer', attributes: ['id', 'name', 'email', 'phone'] }
            ]
        });

        if (!order) {
            console.log('❌ Order not found');
            return;
        }

        console.log('\n📦 ORDER DETAILS');
        console.log('================');
        console.log('Order Number:', order.orderNumber);
        console.log('User ID:', order.userId);
        console.log('Total:', order.total);
        console.log('Payment Method:', order.paymentMethod);
        console.log('Payment Type:', order.paymentType);
        console.log('Payment Sub Type:', order.paymentSubType);
        console.log('Payment Confirmed:', order.paymentConfirmed);
        console.log('Status:', order.status);
        console.log('Created At:', order.createdAt);

        // Get all transactions for this order
        const transactions = await Transaction.findAll({
            where: { orderId: order.id },
            order: [['createdAt', 'DESC']]
        });

        console.log('\n💳 TRANSACTIONS');
        console.log('================');
        transactions.forEach((t, i) => {
            console.log(`\n${i + 1}. Transaction ID: ${t.id}`);
            console.log('   User ID:', t.userId);
            console.log('   Amount:', t.amount);
            console.log('   Type:', t.type);
            console.log('   Status:', t.status);
            console.log('   Description:', t.description);
            console.log('   Wallet Type:', t.walletType);
            console.log('   Created At:', t.createdAt);
        });

        // Get current wallet balance
        if (order.userId) {
            const wallet = await Wallet.findOne({
                where: { userId: order.userId }
            });

            console.log('\n👛 CURRENT WALLET');
            console.log('================');
            if (wallet) {
                console.log('Current Balance:', wallet.balance);
                console.log('Last Updated:', wallet.updatedAt);
            } else {
                console.log('No wallet found for user');
            }

            // Get all wallet transactions for this user
            const userTransactions = await Transaction.findAll({
                where: { 
                    userId: order.userId,
                    walletType: 'customer'
                },
                order: [['createdAt', 'DESC']],
                limit: 10
            });

            console.log('\n📊 RECENT WALLET TRANSACTIONS (Last 10)');
            console.log('========================================');
            userTransactions.forEach((t, i) => {
                console.log(`\n${i + 1}. ${t.type.toUpperCase()} - KES ${t.amount}`);
                console.log('   Status:', t.status);
                console.log('   Description:', t.description);
                console.log('   Created:', t.createdAt);
            });
        }

        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
}

checkOrderPayment();
