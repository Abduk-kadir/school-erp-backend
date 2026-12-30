'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class ticket_category extends Model {
    static associate(models) {
      ticket_category.belongsTo(models.StaffRegistration, {
        foreignKey: 'created_by',
        as: 'createdUser',
      });
      models.StaffRegistration.hasMany(ticket_category, {
        foreignKey: 'created_by',
        as: 'ticketCategories',
      });
      ticket_category.hasMany(models.ticket, {
        foreignKey: 'category_id',
        as: 'tickets',
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      });
      ticket_category.hasMany(models.ticket_category_user, {
        foreignKey: 'category_id',
        as: 'ticketCategoryUsers',
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      });
    }
  }

  ticket_category.init(
    {
      name: {
        allowNull: false,
        type: DataTypes.STRING(100),
      },
      description: {
        allowNull: true,
        type: DataTypes.TEXT,
      },
      is_active: {
        allowNull: false,
        type: DataTypes.BOOLEAN,
        defaultValue: true,
      },
      created_by: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
    },
    {
      sequelize,
      modelName: 'ticket_category',
      tableName: 'ticket_categories',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return ticket_category;
};
