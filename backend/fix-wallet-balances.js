/**
 * Script to fix wallet balances for users affected by transfer bug
 * 
 * The bug: transferEarningsToCustomerWallet() created transaction records 
 * but never updated Wallet.balance field
 * 
 * This script:
 * 1. Finds all transfer transactions (both debit and credit sides)
 * 2. For each user, recalculates what their balance SHOULD be
 * 3. Updates the Wallet.balance to match the transaction history
 * 
 * Run: node backend/fix-wallet-balances.js [--dry-run]
 */

const { User, Wallet, Transaction, sequelize } = require('./database/models.registry');
const { Op } = require('sequelize');

const DRY_RUN = process.argv.includes('--dry-run');

async function fixWalletBalances() {
    try {
        console.log(`\n🔧 ${DRY_RUN ? '[DRY RUN]' : ''} Fixing wallet balances affected by transfer bug...\n`);

        // Find all users who have transfer transactions
        const transferTxs = await Transaction.findAll({
            where: {
                [Op.or]: [
                    { description: { [Op.like]: '%Transfer to Customer Shopping Wallet%' } },
                    { description: { [Op.like]: '%Funded from%Earnings%' } }
                ]
            },
            order: [['createdAt', 'ASC']]
        });

        const affectedUserIds = [...new Set(transferTxs.map(tx => tx.userId))];
        console.log(`📊 Found ${transferTxs.length} transfer transactions affecting ${affectedUserIds.length} users\n`);

        let fixedCount = 0;
        let skippedCount = 0;

        for (const userId of affectedUserIds) {
            const user = await User.findByPk(userId);
            if (!user) {
                console.log(`⚠️  User ${userId} not found, skipping...`);
                continue;
            }

            // Get current wallet
            let wallet = await Wallet.findOne({ where: { userId } });
            if (!wallet) {
                console.log(`⚠️  ${user.name}: No wallet found, creating one...`);
                if (!DRY_RUN) {
                    wallet = await Wallet.create({ userId, balance: 0, pendingBalance: 0, successBalance: 0 });
                }
            }

            // Calculate what balance SHOULD be from transactions
            const allTxs = await Transaction.findAll({
                where: { userId, walletType: 'customer' },
                order: [['createdAt', 'ASC']]
            });

            let calculatedBalance = 0;
            const txLog = [];

            allTxs.forEach(tx => {
                if (tx.status === 'completed') {
                    if (tx.type === 'credit') {
                        calculatedBalance += parseFloat(tx.amount);
                        txLog.push(`  + ${tx.amount} | ${tx.description}`);
                    } else if (tx.type === 'debit') {
                        calculatedBalance -= parseFloat(tx.amount);
                        txLog.push(`  - ${tx.amount} | ${tx.description}`);
                    }
                }
            });

            calculatedBalance = Math.max(0, parseFloat(calculatedBalance.toFixed(2)));
            const currentBalance = wallet ? parseFloat(wallet.balance || 0) : 0;
            const difference = calculatedBalance - currentBalance;

            if (Math.abs(difference) < 0.01) {
                console.log(`✅ ${user.name} (${user.email}): Balance correct (KES ${currentBalance})`);
                skippedCount++;
                continue;
            }

            console.log(`\n🔄 ${user.name} (${user.email}):`);
            console.log(`   Current Balance: KES ${currentBalance}`);
            console.log(`   Calculated Balance: KES ${calculatedBalance}`);
            console.log(`   Difference: KES ${difference}`);
            console.log(`\n   Transaction History (${allTxs.length} customer transactions):`);
            txLog.forEach(log => console.log(log));

            if (!DRY_RUN) {
                await wallet.update({ balance: calculatedBalance });
                console.log(`   ✅ Updated wallet balance to KES ${calculatedBalance}`);
                fixedCount++;
            } else {
                console.log(`   [DRY RUN] Would update balance to KES ${calculatedBalance}`);
            }
        }

        console.log(`\n${'='.repeat(60)}`);
        console.log(`📊 Summary:`);
        console.log(`   - Total users checked: ${affectedUserIds.length}`);
        console.log(`   - Balances corrected: ${fixedCount}`);
        console.log(`   - Already correct: ${skippedCount}`);
        
        if (DRY_RUN) {
            console.log(`\n⚠️  DRY RUN MODE - No changes were made`);
            console.log(`   To apply fixes, run: node backend/fix-wallet-balances.js`);
        } else {
            console.log(`\n✅ Wallet balances fixed successfully!`);
        }

    } catch (error) {
        console.error('❌ Error fixing wallet balances:', error);
        throw error;
    } finally {
        await sequelize.close();
    }
}

// Run the fix
fixWalletBalances().catch(console.error);
