'use strict';

/**
 * Expands Order.paymentType and Order.paymentSubType ENUMs in MySQL to match
 * dynamic payment_methods codes (mpesa_till, mpesa_paybill, stk_push, wallet, voucher),
 * and repairs any legacy/truncated Order.status rows ('', 'paid', 'placed').
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const dialect = queryInterface.sequelize.getDialect();

    if (dialect === 'mysql') {
      await queryInterface.sequelize.query(
        "ALTER TABLE `Order` MODIFY COLUMN `paymentType` ENUM('cash_on_delivery', 'prepay', 'voucher') NULL"
      );
      await queryInterface.sequelize.query(
        "ALTER TABLE `Order` MODIFY COLUMN `paymentSubType` ENUM('cash', 'mpesa', 'mpesa_till', 'mpesa_paybill', 'stk_push', 'wallet', 'voucher', 'bank_transfer', 'paypal', 'mpesa_prepay', 'airtel_money_prepay', 'bank_transfer_prepay', 'lipa_mdogo_mdogo') NULL"
      );
      console.log('✅ Expanded Order.paymentType and Order.paymentSubType ENUMs');
    }

    // Normalize any orders left with truncated empty status or legacy invalid status
    await queryInterface.sequelize.query(
      "UPDATE `Order` SET `status` = 'order_placed' WHERE `status` IN ('', 'paid', 'placed') OR `status` IS NULL"
    );
    console.log('✅ Normalized any legacy/empty Order.status rows to order_placed');
  },

  async down(queryInterface, Sequelize) {
    const dialect = queryInterface.sequelize.getDialect();
    if (dialect === 'mysql') {
      await queryInterface.sequelize.query(
        "UPDATE `Order` SET `paymentType` = 'prepay' WHERE `paymentType` = 'voucher'"
      );
      await queryInterface.sequelize.query(
        "UPDATE `Order` SET `paymentSubType` = 'mpesa' WHERE `paymentSubType` IN ('mpesa_till', 'mpesa_paybill', 'stk_push', 'wallet', 'voucher')"
      );
      await queryInterface.sequelize.query(
        "ALTER TABLE `Order` MODIFY COLUMN `paymentType` ENUM('cash_on_delivery', 'prepay') NULL"
      );
      await queryInterface.sequelize.query(
        "ALTER TABLE `Order` MODIFY COLUMN `paymentSubType` ENUM('cash', 'mpesa', 'bank_transfer', 'paypal', 'mpesa_prepay', 'airtel_money_prepay', 'bank_transfer_prepay', 'lipa_mdogo_mdogo') NULL"
      );
    }
  }
};
