'use strict';

/**
 * Migration: Ensure voucher and order-catchup columns exist on `Order` table.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const desc = await queryInterface.describeTable('Order');

    const columns = [
      {
        name: 'voucherCode',
        def: { type: Sequelize.STRING, allowNull: true }
      },
      {
        name: 'voucherAmount',
        def: { type: Sequelize.FLOAT, defaultValue: 0 }
      },
      {
        name: 'cashbackProcessed',
        def: { type: Sequelize.BOOLEAN, defaultValue: false }
      },
      {
        name: 'cashbackAmount',
        def: { type: Sequelize.FLOAT, defaultValue: 0 }
      },
      {
        name: 'promoCode',
        def: { type: Sequelize.STRING, allowNull: true }
      },
      {
        name: 'discountAmount',
        def: { type: Sequelize.FLOAT, defaultValue: 0 }
      }
    ];

    for (const col of columns) {
      if (!desc[col.name]) {
        await queryInterface.addColumn('Order', col.name, col.def);
        console.log(`✅ Added Order.${col.name}`);
      } else {
        console.log(`⏭️ Order.${col.name} already exists, skipping`);
      }
    }
  },

  async down(queryInterface) {
    const desc = await queryInterface.describeTable('Order');
    if (desc.voucherAmount) await queryInterface.removeColumn('Order', 'voucherAmount');
    if (desc.voucherCode) await queryInterface.removeColumn('Order', 'voucherCode');
  }
};
