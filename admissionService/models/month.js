'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class month extends Model {
    static associate(models) {
      month.hasMany(models.working_day_assignment, {
        foreignKey: 'month_id',
        as: 'workingDayAssignments',
      });
    }
  }

  month.init(
    {
      month_name: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
    },
    {
      sequelize,
      modelName: 'month',
      tableName: 'months',
    }
  );

  return month;
};
