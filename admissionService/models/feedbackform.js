'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class feedback_form extends Model {
    static associate(models) {
      feedback_form.hasMany(models.feedback_que_assignment_setting, {
        foreignKey: 'form_id',
        as: 'assignments',
      });
      feedback_form.hasMany(models.feedback_submission, {
        foreignKey: 'form_id',
        as: 'submissions',
      });
    }
  }

  feedback_form.init(
    {
      feedback_name: {
        allowNull: false,
        type: DataTypes.STRING(200),
      },
      description: {
        allowNull: true,
        type: DataTypes.TEXT,
      },
      feedback_type: {
        allowNull: false,
        type: DataTypes.ENUM('Teacher', 'Student', 'Parent'),
      },
      start_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      end_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      status: {
        allowNull: false,
        type: DataTypes.ENUM('draft', 'published', 'closed', 'archived'),
        defaultValue: 'draft',
      },
      number_of_que_per_page: {
        allowNull: false,
        type: DataTypes.SMALLINT.UNSIGNED,
        defaultValue: 5,
      },
    },
    {
      sequelize,
      modelName: 'feedback_form',
      tableName: 'feedback_forms',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return feedback_form;
};
