'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class lead_notification extends Model {
    static associate(models) {
      lead_notification.belongsTo(models.lead, {
        foreignKey: 'lead_id',
        as: 'lead',
      });
      lead_notification.belongsTo(models.lead_followup, {
        foreignKey: 'followup_id',
        as: 'followup',
      });
      lead_notification.belongsTo(models.StaffRegistration, {
        foreignKey: 'user_id',
        as: 'user',
      });
    }
  }

  lead_notification.init(
    {
      lead_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      followup_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      user_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      type: {
        allowNull: false,
        type: DataTypes.STRING(50),
      },
      title: {
        allowNull: false,
        type: DataTypes.STRING(255),
      },
      message: {
        allowNull: false,
        type: DataTypes.TEXT,
      },
      scheduled_at: {
        allowNull: false,
        type: DataTypes.DATE,
      },
      sent_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      read_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      status: {
        allowNull: false,
        type: DataTypes.ENUM('Pending', 'Sent', 'Failed'),
        defaultValue: 'Pending',
      },
    },
    {
      sequelize,
      modelName: 'lead_notification',
      tableName: 'lead_notifications',
      createdAt: 'created_at',
      updatedAt: false,
      indexes: [
        {
          name: 'idx_lead_notifications_lead_id',
          fields: ['lead_id'],
        },
        {
          name: 'idx_lead_notifications_followup_id',
          fields: ['followup_id'],
        },
        {
          name: 'idx_lead_notifications_user_id',
          fields: ['user_id'],
        },
        {
          name: 'idx_lead_notifications_status',
          fields: ['status'],
        },
        {
          name: 'idx_lead_notifications_scheduled_at',
          fields: ['scheduled_at'],
        },
        {
          name: 'idx_lead_notifications_status_scheduled_at',
          fields: ['status', 'scheduled_at'],
        },
        {
          name: 'idx_lead_notifications_user_id_read_at',
          fields: ['user_id', 'read_at'],
        },
        {
          name: 'idx_lead_notifications_lead_id_status',
          fields: ['lead_id', 'status'],
        },
      ],
    }
  );

  return lead_notification;
};
