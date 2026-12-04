'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class result_attendance extends Model {
    static associate(models) {
      result_attendance.belongsTo(models.exam_scheme, {
        foreignKey: 'exam_scheme_id',
        as: 'scheme',
      });
      result_attendance.belongsTo(models.month, {
        foreignKey: 'month_id',
        as: 'monthInfo',
      });
      result_attendance.belongsTo(models.par_student_personal_information, {
        foreignKey: 'reg_no',
        targetKey: 'reg_no',
        as: 'student',
      });
    }
  }

  result_attendance.init(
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
      month_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      present_day: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      working_day: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
    },
    {
      sequelize,
      modelName: 'result_attendance',
      tableName: 'result_attendances',
    }
  );

  return result_attendance;
};
