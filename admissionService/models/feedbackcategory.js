'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class feedback_category extends Model {
    static associate(models) {
      feedback_category.hasMany(models.feedback_question, {
        foreignKey: 'category_id',
        as: 'questions',
      });
    }
  }

  feedback_category.init(
    {
      category_name: {
        allowNull: false,
        unique: true,
        type: DataTypes.STRING(100),
      },
      order_by: {
        allowNull: false,
        type: DataTypes.INTEGER.UNSIGNED,
        defaultValue: 0,
      },
    },
    {
      sequelize,
      modelName: 'feedback_category',
      tableName: 'feedback_category',
      timestamps: false,
    }
  );

  return feedback_category;
};
