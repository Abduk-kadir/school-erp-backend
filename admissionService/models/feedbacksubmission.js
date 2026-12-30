'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class feedback_submission extends Model {
    static associate(models) {
      feedback_submission.belongsTo(models.feedback_form, {
        foreignKey: 'form_id',
        as: 'form',
      });
      feedback_submission.belongsTo(models.feedback_que_assignment_setting, {
        foreignKey: 'setting_id',
        as: 'assignment',
      });
      feedback_submission.belongsTo(models.par_student_personal_information, {
        foreignKey: 'student_id',
        as: 'student',
      });
      feedback_submission.belongsTo(models.StaffRegistration, {
        foreignKey: 'teacher_id',
        as: 'teacher',
      });
      feedback_submission.hasMany(models.feedback_answer, {
        foreignKey: 'submission_id',
        as: 'answers',
      });
    }
  }

  feedback_submission.init(
    {
      form_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      setting_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      student_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      teacher_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      submission_status: {
        allowNull: false,
        type: DataTypes.ENUM('in_progress', 'submitted'),
        defaultValue: 'in_progress',
      },
      started_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      submitted_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
    },
    {
      sequelize,
      modelName: 'feedback_submission',
      tableName: 'feedback_submissions',
      timestamps: false,
    }
  );

  return feedback_submission;
};
