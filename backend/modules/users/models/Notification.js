const { DataTypes } = require('sequelize');
const { emitRealtimeUpdate, emitToUser } = require('../../../utils/realtimeEmitter');

module.exports = (sequelize, DataTypes) => {

  const Notification = sequelize.define('Notification', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    title: { type: DataTypes.STRING, allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    type: { type: DataTypes.STRING, defaultValue: 'info' }, // info, success, warning, alert
    read: { type: DataTypes.BOOLEAN, defaultValue: false },
  }, {
    freezeTableName: true,
    timestamps: true,
  });

  Notification.afterCreate(async (notification) => {
    try {
      const payload = {
        id: notification.id,
        userId: notification.userId,
        title: notification.title,
        message: notification.message,
        type: notification.type || 'info',
        read: notification.read,
        createdAt: notification.createdAt
      };
      // Immediately notify the specific user room with the full notification payload
      emitToUser(notification.userId, 'notification:new', payload);
      // Trigger background cache invalidation for the notifications scope
      emitRealtimeUpdate('notifications', { userId: notification.userId, notificationId: notification.id });
    } catch (err) {
      console.warn('[Notification.afterCreate] Realtime emit error:', err.message);
    }
  });

  Notification.associate = function (models) {
    Notification.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });
  };

  return Notification;
};
