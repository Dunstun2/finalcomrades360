'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Create FastFoodWorkers table
    await queryInterface.createTable('FastFoodWorkers', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'User',
          key: 'id'
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
        comment: 'Worker user account'
      },
      sellerId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'User',
          key: 'id'
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
        comment: 'Seller/Kitchen owner who created this worker'
      },
      fastFoodId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'FastFoods',
          key: 'id'
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
        comment: 'FastFood item assigned to worker'
      },
      name: {
        type: Sequelize.STRING,
        allowNull: false,
        comment: 'Worker full name'
      },
      phone: {
        type: Sequelize.STRING,
        allowNull: false,
        comment: 'Worker contact number'
      },
      email: {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Worker email (optional)'
      },
      notificationChannels: {
        type: Sequelize.JSON,
        defaultValue: { whatsapp: true, sms: true, email: false, inApp: true },
        comment: 'Preferred notification channels'
      },
      isActive: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
        comment: 'Whether worker is currently active'
      },
      permissions: {
        type: Sequelize.JSON,
        defaultValue: { 
          viewOrders: true, 
          acceptOrders: true, 
          markReady: true, 
          markPacked: true,
          toggleAvailability: true
        },
        comment: 'Worker permissions for their assigned fastfood'
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    // Add indexes
    await queryInterface.addIndex('FastFoodWorkers', ['userId']);
    await queryInterface.addIndex('FastFoodWorkers', ['sellerId']);
    await queryInterface.addIndex('FastFoodWorkers', ['fastFoodId']);
    await queryInterface.addIndex('FastFoodWorkers', ['sellerId', 'fastFoodId']);

    // 2. Add delivery fee differentiation fields to FastFoods table
    const tableInfo = await queryInterface.describeTable('FastFoods');
    
    if (!tableInfo.prepareOnOrderDeliveryFee) {
      await queryInterface.addColumn('FastFoods', 'prepareOnOrderDeliveryFee', {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        defaultValue: null,
        comment: 'Delivery fee for prepare-on-order items (set by superadmin)'
      });
    }

    if (!tableInfo.readyToOrderDeliveryFee) {
      await queryInterface.addColumn('FastFoods', 'readyToOrderDeliveryFee', {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        defaultValue: null,
        comment: 'Delivery fee for ready-to-order items (uses platform default if null)'
      });
    }

    // 3. Add worker-related fields to OrderItems table for tracking
    const orderItemsTableInfo = await queryInterface.describeTable('OrderItem');
    
    if (!orderItemsTableInfo.workerAcceptedAt) {
      await queryInterface.addColumn('OrderItem', 'workerAcceptedAt', {
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'When worker accepted this order item'
      });
    }

    if (!orderItemsTableInfo.workerAcceptedBy) {
      await queryInterface.addColumn('OrderItem', 'workerAcceptedBy', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'FastFoodWorkers',
          key: 'id'
        },
        comment: 'Worker who accepted the order'
      });
    }

    if (!orderItemsTableInfo.workerPackedAt) {
      await queryInterface.addColumn('OrderItem', 'workerPackedAt', {
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'When worker marked item as packed'
      });
    }

    if (!orderItemsTableInfo.workerPackedBy) {
      await queryInterface.addColumn('OrderItem', 'workerPackedBy', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'FastFoodWorkers',
          key: 'id'
        },
        comment: 'Worker who packed the order'
      });
    }

    if (!orderItemsTableInfo.orderItemStatus) {
      await queryInterface.addColumn('OrderItem', 'orderItemStatus', {
        type: Sequelize.ENUM('pending', 'accepted', 'preparing', 'ready', 'packed', 'delivered'),
        defaultValue: 'pending',
        allowNull: false,
        comment: 'Individual item status for fastfood orders'
      });
    }
  },

  async down(queryInterface, Sequelize) {
    // Remove columns from OrderItem
    await queryInterface.removeColumn('OrderItem', 'orderItemStatus');
    await queryInterface.removeColumn('OrderItem', 'workerPackedBy');
    await queryInterface.removeColumn('OrderItem', 'workerPackedAt');
    await queryInterface.removeColumn('OrderItem', 'workerAcceptedBy');
    await queryInterface.removeColumn('OrderItem', 'workerAcceptedAt');

    // Remove columns from FastFoods
    await queryInterface.removeColumn('FastFoods', 'readyToOrderDeliveryFee');
    await queryInterface.removeColumn('FastFoods', 'prepareOnOrderDeliveryFee');

    // Drop FastFoodWorkers table
    await queryInterface.dropTable('FastFoodWorkers');
  }
};
