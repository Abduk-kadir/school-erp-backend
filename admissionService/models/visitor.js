'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class visitor extends Model {
    static associate(models) {
      visitor.belongsTo(models.StaffRegistration, {
        foreignKey: 'added_by',
        as: 'addedBy',
      });
      visitor.hasMany(models.visitor_visit, {
        foreignKey: 'visitor_id',
        as: 'visits',
      });
    }
  }

  visitor.init(
    {
      fullname: DataTypes.STRING,
      company_name: DataTypes.STRING,
      mobile_no: DataTypes.STRING,
      email_id: DataTypes.STRING,
      address: DataTypes.TEXT,
      added_by: DataTypes.INTEGER,
      otp: DataTypes.STRING,
      photo: DataTypes.STRING,
      verification_flag: {
        type: DataTypes.TINYINT,
        defaultValue: 0,
      },
    },
    {
      sequelize,
      modelName: 'visitor',
      tableName: 'visitors',
      createdAt: 'created',
      updatedAt: 'modified',
    }
  );

  return visitor;
};
