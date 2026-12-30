'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class feedback_question extends Model {
    static associate(models) {
      feedback_question.belongsTo(models.feedback_category, {
        foreignKey: 'category_id',
        as: 'category',
      });
      feedback_question.hasMany(models.feedback_option, {
        foreignKey: 'que_id',
        as: 'options',
      });
      feedback_question.hasMany(models.feedback_answer, {
        foreignKey: 'question_id',
        as: 'answers',
      });
    }
  }

  feedback_question.init(
    {
      question_text: {
        allowNull: false,
        type: DataTypes.TEXT,
      },
      question_type: {
        allowNull: false,
        type: DataTypes.ENUM('single_choice', 'multiple_choice', 'text'),
      },
      is_compulsory: {
        allowNull: false,
        type: DataTypes.TINYINT,
        defaultValue: 1,
      },
      order_by: {
        allowNull: false,
        type: DataTypes.INTEGER.UNSIGNED,
        defaultValue: 0,
      },
      category_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      min_selections: {
        allowNull: true,
        type: DataTypes.SMALLINT.UNSIGNED,
      },
      max_selections: {
        allowNull: true,
        type: DataTypes.SMALLINT.UNSIGNED,
      },
    },
    {
      sequelize,
      modelName: 'feedback_question',
      tableName: 'feedback_questions',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return feedback_question;
};
