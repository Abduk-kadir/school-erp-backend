'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class lead_source extends Model {
    static associate(models) {
      lead_source.hasMany(models.lead, {
        foreignKey: 'lead_source_id',
        as: 'leads',
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      });
    }
  }

  lead_source.init(
    {
      name: {
        allowNull: false,
        type: DataTypes.STRING(100),
      },
      code: {
        unique: 'uq_lead_sources_code',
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
      modelName: 'lead_source',
      tableName: 'lead_sources',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [
        {
          name: 'uq_lead_sources_code',
          unique: true,
          fields: ['code'],
        },
        {
          name: 'idx_lead_sources_status_display_order',
          fields: ['status', 'display_order'],
        },
      ],
    }
  );

  return lead_source;
};
