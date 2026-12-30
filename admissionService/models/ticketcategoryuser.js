'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class ticket_category_user extends Model {
    static associate(models) {
      const cascade = { onUpdate: 'CASCADE', onDelete: 'CASCADE' };

      ticket_category_user.belongsTo(models.ticket_category, {
        foreignKey: 'category_id',
        as: 'category',
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      });
      ticket_category_user.belongsTo(models.StaffRegistration, {
        foreignKey: 'user_id',
        as: 'user',
        ...cascade,
      });
      models.StaffRegistration.hasMany(ticket_category_user, {
        foreignKey: 'user_id',
        as: 'ticketAssignments',
        ...cascade,
      });
      ticket_category_user.belongsTo(models.class_master, {
        foreignKey: 'class_id',
        as: 'class',
        ...cascade,
      });
      models.class_master.hasMany(ticket_category_user, {
        foreignKey: 'class_id',
        as: 'ticketAssignments',
        ...cascade,
      });
      ticket_category_user.belongsTo(models.division_master, {
        foreignKey: 'division_id',
        as: 'division',
        ...cascade,
      });
      models.division_master.hasMany(ticket_category_user, {
        foreignKey: 'division_id',
        as: 'ticketAssignments',
        ...cascade,
      });
      ticket_category_user.belongsTo(models.StaffRegistration, {
        foreignKey: 'created_by',
        as: 'createdUser',
      });
      models.StaffRegistration.hasMany(ticket_category_user, {
        foreignKey: 'created_by',
        as: 'createdAssignments',
      });
    }
  }

  ticket_category_user.init(
    {
      category_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      user_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      class_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      division_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      created_by: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
    },
    {
      sequelize,
      modelName: 'ticket_category_user',
      tableName: 'ticket_category_users',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return ticket_category_user;
};
