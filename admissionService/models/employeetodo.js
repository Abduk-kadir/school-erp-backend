'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class employee_todo extends Model {
    static associate(models) {
      employee_todo.belongsTo(models.StaffRegistration, {
        foreignKey: 'added_by',
        as: 'addedBy',
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      });
    }
  }

  employee_todo.init(
    {
      message: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      datetime: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      added_by: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: 'employee_todo',
      tableName: 'employee_todos',
      createdAt: 'created',
      updatedAt: 'modified',
      indexes: [
        {
          name: 'idx_todo_added_by',
          fields: ['added_by'],
        },
        {
          name: 'idx_todo_datetime',
          fields: ['datetime'],
        },
      ],
    }
  );

  return employee_todo;
};
