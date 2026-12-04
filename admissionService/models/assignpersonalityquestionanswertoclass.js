'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class assign_personality_question_answer_to_class extends Model {
    static associate(models) {
      assign_personality_question_answer_to_class.belongsTo(models.exam_scheme, {
        foreignKey: 'exam_scheme_id',
        as: 'scheme',
      });
      assign_personality_question_answer_to_class.belongsTo(models.personality_question, {
        foreignKey: 'question_id',
        as: 'questionInfo',
      });
    }
  }

  assign_personality_question_answer_to_class.init(
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      exam_scheme_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      question_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      sequence: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: 'assign_personality_question_answer_to_class',
      tableName: 'assign_personality_question_answer_to_classes',
    }
  );

  return assign_personality_question_answer_to_class;
};
