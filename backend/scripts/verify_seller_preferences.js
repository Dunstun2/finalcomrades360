const path = require('path');
const { Sequelize } = require('sequelize');

// Load environment
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

// Create sequelize instance
const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: path.join(__dirname, '../database.sqlite'),
    logging: false
});

async function verifySellerPreferences() {
    try {
        console.log('🔍 Verifying seller preference columns...\n');

        // Check if columns exist
        const [results] = await sequelize.query(`
            SELECT 
                name,
                sql 
            FROM sqlite_master 
            WHERE type='table' AND name='User'
        `);

        if (results.length > 0) {
            console.log('✅ User table schema:');
            console.log(results[0].sql);
            console.log('\n');
        }

        // Check the columns specifically
        const [columns] = await sequelize.query(`PRAGMA table_info(User)`);

        const sellerColumns = columns.filter(col =>
            ['sellsProducts', 'sellsFastFood', 'offersServices'].includes(col.name)
        );

        if (sellerColumns.length === 3) {
            console.log('✅ All seller preference columns exist:');
            sellerColumns.forEach(col => {
                console.log(`   - ${col.name} (${col.type}, default: ${col.dflt_value})`);
            });
        } else {
            console.log('❌ Missing seller preference columns!');
            console.log('Found:', sellerColumns.map(c => c.name));
        }

        // Test query
        const [testResult] = await sequelize.query(`
            SELECT 
                id, 
                name, 
                role,
                sellsProducts,
                sellsFastFood,
                offersServices
            FROM User 
            WHERE role='seller' OR roles LIKE '%seller%'
            LIMIT 5
        `);

        if (testResult.length > 0) {
            console.log('\n✅ Sample seller data:');
            testResult.forEach(seller => {
                console.log(`   - ${seller.name} (ID: ${seller.id})`);
                console.log(`     Products: ${seller.sellsProducts}, FastFood: ${seller.sellsFastFood}, Services: ${seller.offersServices}`);
            });
        } else {
            console.log('\n📝 No sellers found in database');
        }

        await sequelize.close();
        console.log('\n✅ Verification complete!');
    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

verifySellerPreferences();
