'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class forminsturction extends Model {
    static associate() {}
  }

  forminsturction.init(
    {
      instruction: {
        allowNull: false,
        type: DataTypes.TEXT('long'),
      },
    },
    {
      sequelize,
      modelName: 'forminsturction',
      tableName: 'forminsturctions',
    }
  );

  return forminsturction;
};
