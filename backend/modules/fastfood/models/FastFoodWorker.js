const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const FastFoodWorker = sequelize.define('FastFoodWorker', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        userId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            comment: 'Worker user account'
        },
        sellerId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            comment: 'Seller/Kitchen owner who created this worker'
        },
        fastFoodId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            comment: 'FastFood item assigned to worker'
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false,
            comment: 'Worker full name'
        },
        phone: {
            type: DataTypes.STRING,
            allowNull: false,
            comment: 'Worker contact number'
        },
        email: {
            type: DataTypes.STRING,
            allowNull: true,
            comment: 'Worker email (optional)'
        },
        notificationChannels: {
            type: DataTypes.JSON,
            defaultValue: { whatsapp: true, sms: true, email: false, inApp: true },
            comment: 'Preferred notification channels'
        },
        isActive: {
            type: DataTypes.BOOLEAN,
            defaultValue: true,
            comment: 'Whether worker is currently active'
        },
        permissions: {
            type: DataTypes.JSON,
            defaultValue: { 
                viewOrders: true, 
                acceptOrders: true, 
                markReady: true, 
                markPacked: true,
                toggleAvailability: true
            },
            comment: 'Worker permissions for their assigned fastfood'
        }
    }, {
        tableName: 'FastFoodWorkers',
        timestamps: true,
        indexes: [
            {
                fields: ['userId']
            },
            {
                fields: ['sellerId']
            },
            {
                fields: ['fastFoodId']
            },
            {
                fields: ['sellerId', 'fastFoodId']
            }
        ]
    });

    // Define associations
    FastFoodWorker.associate = (models) => {
        // Worker belongs to a User account
        FastFoodWorker.belongsTo(models.User, {
            foreignKey: 'userId',
            as: 'user'
        });

        // Worker belongs to a Seller
        FastFoodWorker.belongsTo(models.User, {
            foreignKey: 'sellerId',
            as: 'seller'
        });

        // Worker is assigned to a FastFood item
        FastFoodWorker.belongsTo(models.FastFood, {
            foreignKey: 'fastFoodId',
            as: 'fastFood'
        });
    };

    return FastFoodWorker;
};
