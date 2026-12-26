'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableDesc = await queryInterface.describeTable('vouchers');
    if (tableDesc.buyerEmail) {
      await queryInterface.changeColumn('vouchers', 'buyerEmail', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Email of the buyer (optional)'
      });
      console.log('✅ Updated vouchers.buyerEmail to allow NULL');
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      "UPDATE vouchers SET buyerEmail = '' WHERE buyerEmail IS NULL"
    );
    await queryInterface.changeColumn('vouchers', 'buyerEmail', {
      type: Sequelize.STRING,
      allowNull: false
    });
  }
};
