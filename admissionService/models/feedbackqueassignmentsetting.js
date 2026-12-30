'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class feedback_que_assignment_setting extends Model {
    static associate(models) {
      feedback_que_assignment_setting.belongsTo(models.feedback_form, {
        foreignKey: 'form_id',
        as: 'form',
      });
      feedback_que_assignment_setting.belongsTo(models.class_master, {
        foreignKey: 'class_id',
        as: 'class',
      });
      feedback_que_assignment_setting.belongsTo(models.division_master, {
        foreignKey: 'division_id',
        as: 'division',
      });
      feedback_que_assignment_setting.belongsTo(models.StaffRegistration, {
        foreignKey: 'teacher_id',
        as: 'teacher',
      });
      feedback_que_assignment_setting.belongsTo(models.Subject, {
        foreignKey: 'subject_id',
        as: 'subject',
      });
      feedback_que_assignment_setting.hasMany(models.feedback_submission, {
        foreignKey: 'setting_id',
        as: 'submissions',
      });
    }
  }

  feedback_que_assignment_setting.init(
    {
      form_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      question_ids: {
        allowNull: false,
        type: DataTypes.TEXT,
      },
      class_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      teacher_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      subject_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      division_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      status: {
        allowNull: false,
        type: DataTypes.STRING(20),
        defaultValue: 'active',
      },
    },
    {
      sequelize,
      modelName: 'feedback_que_assignment_setting',
      tableName: 'feedback_que_assignment_settings',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return feedback_que_assignment_setting;
};
