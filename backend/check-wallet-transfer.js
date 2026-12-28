/**
 * Diagnostic script to check wallet transfer issues
 * Run: node backend/check-wallet-transfer.js <userId>
 */

const { User, Wallet, Transaction, sequelize } = require('./database/models.registry');
const { getUserRoleBalances } = require('./utils/walletHelpers');

async function checkWalletTransfer(userId) {
    try {
        console.log(`\n🔍 Checking wallet state for user ${userId}...\n`);

        // 1. Get User
        const user = await User.findByPk(userId);
        if (!user) {
            console.error(`❌ User ${userId} not found`);
            return;
        }
        console.log(`✅ User: ${user.name} (${user.email}) - Role: ${user.role}`);

        // 2. Get Wallet
        const wallet = await Wallet.findOne({ where: { userId } });
        if (!wallet) {
            console.log(`⚠️ No wallet record found for user ${userId}`);
        } else {
            console.log(`\n💰 Wallet Record:`);
            console.log(`   - Balance: KES ${wallet.balance}`);
            console.log(`   - Pending Balance: KES ${wallet.pendingBalance}`);
            console.log(`   - Success Balance: KES ${wallet.successBalance}`);
            console.log(`   - Updated At: ${wallet.updatedAt}`);
        }

        // 3. Get Role Balances
        console.log(`\n📊 Calculated Role Balances:`);
        const roleData = await getUserRoleBalances(userId);
        console.log(`   - Total Spendable: KES ${roleData.totalSpendableBalance}`);
        console.log(`   - Total Pending: KES ${roleData.totalPendingBalance}`);
        console.log(`   - Total Success: KES ${roleData.totalSuccessBalance}`);
        
        console.log(`\n   Role Breakdown:`);
        Object.entries(roleData.roles).forEach(([role, data]) => {
            if (data.credited > 0 || data.debited > 0 || data.withdrawable > 0) {
                console.log(`   - ${role.toUpperCase()}:`);
                console.log(`     * Credited: KES ${data.credited}`);
                console.log(`     * Debited: KES ${data.debited}`);
                console.log(`     * Withdrawable: KES ${data.withdrawable}`);
                console.log(`     * Pending: KES ${data.pending}`);
                console.log(`     * Success: KES ${data.success}`);
            }
        });

        // 4. Get Recent Transactions
        console.log(`\n📋 Recent Transactions (last 20):`);
        const transactions = await Transaction.findAll({
            where: { userId },
            order: [['createdAt', 'DESC']],
            limit: 20
        });

        if (transactions.length === 0) {
            console.log(`   No transactions found`);
        } else {
            transactions.forEach(tx => {
                const symbol = tx.type === 'credit' ? '➕' : '➖';
                const amount = parseFloat(tx.amount).toFixed(2);
                console.log(`   ${symbol} [${tx.id}] ${tx.walletType || 'unknown'} | ${tx.status} | KES ${amount} | ${tx.description || tx.note}`);
                console.log(`      Created: ${tx.createdAt}`);
            });
        }

        // 5. Check for transfer transactions
        console.log(`\n🔄 Transfer Transactions:`);
        const transferTxs = await Transaction.findAll({
            where: {
                userId,
                description: {
                    [require('sequelize').Op.like]: '%Transfer to Customer%'
                }
            },
            order: [['createdAt', 'DESC']]
        });

        if (transferTxs.length === 0) {
            console.log(`   No transfer transactions found`);
        } else {
            transferTxs.forEach(tx => {
                console.log(`   - [${tx.id}] ${tx.type} ${tx.status} | KES ${tx.amount} | ${tx.description}`);
                console.log(`     Wallet Type: ${tx.walletType} | Created: ${tx.createdAt}`);
            });
        }

        console.log(`\n✅ Diagnostic complete\n`);

    } catch (error) {
        console.error('❌ Error running diagnostic:', error);
    } finally {
        await sequelize.close();
    }
}

// Get userId from command line
const userId = process.argv[2];
if (!userId) {
    console.error('Usage: node backend/check-wallet-transfer.js <userId>');
    process.exit(1);
}

checkWalletTransfer(userId);
