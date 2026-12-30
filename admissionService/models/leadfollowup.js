'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class lead_followup extends Model {
    static associate(models) {
      lead_followup.belongsTo(models.lead, {
        foreignKey: 'lead_id',
        as: 'lead',
      });
      lead_followup.belongsTo(models.StaffRegistration, {
        foreignKey: 'counselor_id',
        as: 'counselor',
      });
      lead_followup.belongsTo(models.StaffRegistration, {
        foreignKey: 'created_by',
        as: 'createdBy',
      });
      lead_followup.hasMany(models.lead_notification, {
        foreignKey: 'followup_id',
        as: 'notifications',
      });
    }
  }

  lead_followup.init(
    {
      lead_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      followup_at: {
        allowNull: false,
        type: DataTypes.DATE,
      },
      type: {
        allowNull: false,
        type: DataTypes.ENUM('Call', 'WhatsApp', 'Email', 'Visit'),
        defaultValue: 'Call',
      },
      counselor_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      status: {
        allowNull: false,
        type: DataTypes.ENUM('Pending', 'Completed', 'Cancelled'),
        defaultValue: 'Pending',
      },
      discussion: {
        allowNull: true,
        type: DataTypes.TEXT,
      },
      response: {
        allowNull: true,
        type: DataTypes.TEXT,
      },
      next_followup_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      completed_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      created_by: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
    },
    {
      sequelize,
      modelName: 'lead_followup',
      tableName: 'lead_followups',
      createdAt: 'created_at',
      updatedAt: false,
      indexes: [
        {
          name: 'idx_lead_followups_lead_id',
          fields: ['lead_id'],
        },
        {
          name: 'idx_lead_followups_followup_at',
          fields: ['followup_at'],
        },
        {
          name: 'idx_lead_followups_next_followup_at',
          fields: ['next_followup_at'],
        },
        {
          name: 'idx_lead_followups_counselor_id',
          fields: ['counselor_id'],
        },
        {
          name: 'idx_lead_followups_status',
          fields: ['status'],
        },
        {
          name: 'idx_lead_followups_lead_id_status',
          fields: ['lead_id', 'status'],
        },
        {
          name: 'idx_lead_followups_status_followup_at',
          fields: ['status', 'followup_at'],
        },
        {
          name: 'idx_lead_followups_counselor_id_status_followup_at',
          fields: ['counselor_id', 'status', 'followup_at'],
        },
      ],
    }
  );

  return lead_followup;
};
