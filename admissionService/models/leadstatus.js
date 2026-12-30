'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class lead_status extends Model {
    static associate(models) {
      lead_status.hasMany(models.lead, {
        foreignKey: 'status_id',
        as: 'leads',
      });
    }
  }

  lead_status.init(
    {
      name: {
        allowNull: false,
        type: DataTypes.STRING(100),
      },
      code: {
        unique: 'uq_lead_statuses_code',
        allowNull: false,
        type: DataTypes.STRING(50),
      },
      display_order: {
        allowNull: false,
        type: DataTypes.INTEGER.UNSIGNED,
        defaultValue: 0,
      },
      status: {
        allowNull: false,
        type: DataTypes.TINYINT.UNSIGNED,
        defaultValue: 1,
      },
    },
    {
      sequelize,
      modelName: 'lead_status',
      tableName: 'lead_statuses',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [
        {
          name: 'uq_lead_statuses_code',
          unique: true,
          fields: ['code'],
        },
        {
          name: 'idx_lead_statuses_status_display_order',
          fields: ['status', 'display_order'],
        },
      ],
    }
  );

  return lead_status;
};
