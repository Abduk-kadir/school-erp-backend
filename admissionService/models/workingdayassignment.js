'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class working_day_assignment extends Model {
    static associate(models) {
      working_day_assignment.belongsTo(models.exam_scheme, {
        foreignKey: 'exam_scheme_id',
        as: 'scheme',
      });
      working_day_assignment.belongsTo(models.class_master, {
        foreignKey: 'class_id',
        as: 'classInfo',
      });
      working_day_assignment.belongsTo(models.term, {
        foreignKey: 'term_id',
        as: 'termInfo',
      });
      working_day_assignment.belongsTo(models.month, {
        foreignKey: 'month_id',
        as: 'monthInfo',
      });
    }
  }

  working_day_assignment.init(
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
      class_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      term_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      month_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: 'working_day_assignment',
      tableName: 'working_day_assignments',
    }
  );

  return working_day_assignment;
};
