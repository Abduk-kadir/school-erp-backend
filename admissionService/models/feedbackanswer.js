'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class feedback_answer extends Model {
    static associate(models) {
      feedback_answer.belongsTo(models.feedback_submission, {
        foreignKey: 'submission_id',
        as: 'submission',
      });
      feedback_answer.belongsTo(models.feedback_question, {
        foreignKey: 'question_id',
        as: 'question',
      });
      feedback_answer.hasMany(models.feedback_answer_option, {
        foreignKey: 'answer_id',
        as: 'selectedOptions',
      });
    }
  }

  feedback_answer.init(
    {
      submission_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      question_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      answer_text: {
        allowNull: true,
        type: DataTypes.TEXT,
      },
      question_status: {
        allowNull: false,
        type: DataTypes.ENUM('pending', 'marked'),
        defaultValue: 'pending',
      },
    },
    {
      sequelize,
      modelName: 'feedback_answer',
      tableName: 'feedback_answers',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return feedback_answer;
};
