'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class lecture_detail extends Model {
    static associate(models) {
      lecture_detail.belongsTo(models.lecture, {
        foreignKey: 'lecture_id',
        as: 'lectureInfo',
      });
    }
  }

  lecture_detail.init(
    {
      lecture_id: DataTypes.INTEGER,
      topic_id: DataTypes.STRING,
      lecture_date: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      number_of_lecture: DataTypes.INTEGER,
      remarks: DataTypes.STRING,
    },
    {
      sequelize,
      modelName: 'lecture_detail',
      tableName: 'lecture_details',
    }
  );

  return lecture_detail;
};
