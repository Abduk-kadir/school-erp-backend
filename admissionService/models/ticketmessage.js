'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class ticket_message extends Model {
    static associate(models) {
      ticket_message.belongsTo(models.ticket, {
        foreignKey: 'ticket_id',
        as: 'ticket',
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      });
      // sender_id is polymorphic (staff or student); it is resolved by sender_type.
    }
  }

  const fileColumns = (no) => ({
    [`file${no}`]: {
      allowNull: true,
      type: DataTypes.STRING(255),
    },
    [`file${no}_original_name`]: {
      allowNull: true,
      type: DataTypes.STRING(255),
    },
    [`file${no}_type`]: {
      allowNull: true,
      type: DataTypes.STRING(100),
    },
  });

  ticket_message.init(
    {
      ticket_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      sender_type: {
        allowNull: false,
        type: DataTypes.ENUM('Student', 'Teacher', 'Admin', 'Staff'),
      },
      sender_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      message: {
        allowNull: false,
        type: DataTypes.TEXT,
      },
      ...fileColumns(1),
      ...fileColumns(2),
      ...fileColumns(3),
    },
    {
      sequelize,
      modelName: 'ticket_message',
      tableName: 'ticket_messages',
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  return ticket_message;
};
