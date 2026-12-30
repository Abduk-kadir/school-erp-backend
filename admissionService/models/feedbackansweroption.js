'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class feedback_answer_option extends Model {
    static associate(models) {
      feedback_answer_option.belongsTo(models.feedback_answer, {
        foreignKey: 'answer_id',
        as: 'answer',
      });
      feedback_answer_option.belongsTo(models.feedback_option, {
        foreignKey: 'option_id',
        as: 'option',
      });
    }
  }

  feedback_answer_option.init(
    {
      answer_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      option_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
    },
    {
      sequelize,
      modelName: 'feedback_answer_option',
      tableName: 'feedback_answer_options',
      timestamps: false,
    }
  );

  return feedback_answer_option;
};
