'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    let tableName = 'Cart';

    try {
      await queryInterface.describeTable(tableName);
    } catch (_) {
      await queryInterface.createTable(tableName, {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        userId: { type: Sequelize.INTEGER, allowNull: false },
        productId: { type: Sequelize.INTEGER, allowNull: true },
        fastFoodId: { type: Sequelize.INTEGER, allowNull: true },
        serviceId: { type: Sequelize.INTEGER, allowNull: true },
        itemType: { type: Sequelize.STRING, allowNull: false, defaultValue: 'product' },
        variantId: { type: Sequelize.STRING, allowNull: true },
        comboId: { type: Sequelize.STRING, allowNull: true },
        cartType: { type: Sequelize.STRING, allowNull: false, defaultValue: 'personal' },
        quantity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
        price: { type: Sequelize.FLOAT, allowNull: false },
        total: { type: Sequelize.FLOAT, allowNull: false },
        deliveryFee: { type: Sequelize.FLOAT, allowNull: true, defaultValue: 0 },
        itemCommission: { type: Sequelize.FLOAT, allowNull: true, defaultValue: 0 },
        batchId: { type: Sequelize.INTEGER, allowNull: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false }
      });
      return;
    }

    const columns = await queryInterface.describeTable(tableName);
    const lowerColumns = new Map(
      Object.keys(columns).map(name => [name.toLowerCase(), name])
    );

    const requiredColumns = {
      cartType: { type: Sequelize.STRING, allowNull: false, defaultValue: 'personal' },
      itemType: { type: Sequelize.STRING, allowNull: false, defaultValue: 'product' },
      variantId: { type: Sequelize.STRING, allowNull: true },
      comboId: { type: Sequelize.STRING, allowNull: true },
      batchId: { type: Sequelize.INTEGER, allowNull: true },
      fastFoodId: { type: Sequelize.INTEGER, allowNull: true },
      serviceId: { type: Sequelize.INTEGER, allowNull: true },
      deliveryFee: { type: Sequelize.FLOAT, allowNull: true, defaultValue: 0 },
      itemCommission: { type: Sequelize.FLOAT, allowNull: true, defaultValue: 0 }
    };

    for (const [name, definition] of Object.entries(requiredColumns)) {
      if (!lowerColumns.has(name.toLowerCase())) {
        await queryInterface.addColumn(tableName, name, definition);
      }
    }
  },

  async down() {
    // Retain cart columns to avoid destructive production rollback.
  }
};
