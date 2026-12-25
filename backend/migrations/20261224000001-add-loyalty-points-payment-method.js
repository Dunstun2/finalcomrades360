'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      // Check if loyalty_points payment method already exists
      const [existing] = await queryInterface.sequelize.query(
        "SELECT id FROM payment_methods WHERE code = 'loyalty_points' LIMIT 1",
        { transaction }
      );

      if (existing.length === 0) {
        const nowFn = queryInterface.sequelize.getDialect() === 'sqlite' ? "datetime('now')" : 'NOW()';
        // Add loyalty_points payment method using raw query
        await queryInterface.sequelize.query(
          `INSERT INTO payment_methods (
            code, name, description, type, isEnabled, isLocked, displayOrder, icon,
            allowedScopes, allowedRoles, minOrderAmount, maxOrderAmount, restrictedCategoryIds,
            instructions, requireProofUpload, badgeText, createdAt, updatedAt
          ) VALUES (
            'loyalty_points',
            'Loyalty Points',
            'Pay using your accumulated loyalty points (10 points = 1 KES)',
            'instant',
            true,
            false,
            8,
            '🎁',
            '[\"marketplace\", \"fastfood\"]',
            '[\"customer\", \"student\"]',
            0,
            null,
            '[]',
            'Your loyalty points will be converted to wallet credit at the configured rate. Points are deducted instantly upon order placement.',
            false,
            'Instant',
            ${nowFn},
            ${nowFn}
          )`,
          { transaction }
        );

        console.log('✅ Added loyalty_points payment method');
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      console.error('❌ Migration error:', error);
      throw error;
    }
  },

  async down(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.sequelize.query(
        "DELETE FROM payment_methods WHERE code = 'loyalty_points'",
        { transaction }
      );

      await transaction.commit();
      console.log('✅ Removed loyalty_points payment method');
    } catch (error) {
      await transaction.rollback();
      console.error('❌ Rollback error:', error);
      throw error;
    }
  }
};
