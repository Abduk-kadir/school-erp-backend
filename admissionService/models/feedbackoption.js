'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class feedback_option extends Model {
    static associate(models) {
      feedback_option.belongsTo(models.feedback_question, {
        foreignKey: 'que_id',
        as: 'question',
      });
      feedback_option.hasMany(models.feedback_answer_option, {
        foreignKey: 'option_id',
        as: 'selections',
      });
    }
  }

  feedback_option.init(
    {
      que_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      opt_label: {
        allowNull: true,
        type: DataTypes.STRING(20),
      },
      opt_text: {
        allowNull: false,
        type: DataTypes.STRING(500),
      },
      option_order: {
        allowNull: false,
        type: DataTypes.INTEGER.UNSIGNED,
        defaultValue: 0,
      },
      is_active: {
        allowNull: false,
        type: DataTypes.TINYINT,
        defaultValue: 1,
      },
    },
    {
      sequelize,
      modelName: 'feedback_option',
      tableName: 'feedback_options',
      timestamps: false,
    }
  );

  return feedback_option;
};
