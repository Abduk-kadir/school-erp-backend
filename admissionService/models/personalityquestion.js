'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class personality_question extends Model {
    static associate(models) {
      personality_question.hasMany(models.assign_personality_question_answer_to_class, {
        foreignKey: 'question_id',
        as: 'assignments',
      });
    }
  }

  personality_question.init(
    {
      question: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: 'personality_question',
      tableName: 'personality_questions',
    }
  );

  return personality_question;
};
