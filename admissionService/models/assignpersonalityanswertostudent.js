'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class assign_personality_answer_to_student extends Model {
    static associate(models) {
      assign_personality_answer_to_student.belongsTo(models.exam_scheme, {
        foreignKey: 'exam_scheme_id',
        as: 'scheme',
      });
      assign_personality_answer_to_student.belongsTo(models.personality_question, {
        foreignKey: 'question_id',
        as: 'questionInfo',
      });
      assign_personality_answer_to_student.belongsTo(models.personality_answer, {
        foreignKey: 'answer_id',
        as: 'answerInfo',
      });
      assign_personality_answer_to_student.belongsTo(models.par_student_personal_information, {
        foreignKey: 'reg_no',
        targetKey: 'reg_no',
        as: 'student',
      });
    }
  }

  assign_personality_answer_to_student.init(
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
      reg_no: {
        type: DataTypes.BIGINT,
        allowNull: false,
      },
      question_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      answer_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: 'assign_personality_answer_to_student',
      tableName: 'assign_personality_answer_to_students',
    }
  );

  return assign_personality_answer_to_student;
};
