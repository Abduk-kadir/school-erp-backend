'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class admissionformsetting extends Model {
    static associate(models) {
      admissionformsetting.belongsTo(models.class_master, {
        foreignKey: 'classid',
        as: 'class',
      });
      models.class_master.hasOne(admissionformsetting, {
        foreignKey: 'classid',
        as: 'admissionFormSetting',
      });
    }
  }

  admissionformsetting.init(
    {
      classid: {
        allowNull: false,
        unique: true,
        type: DataTypes.INTEGER,
      },
      registrationandadmission: {
        allowNull: false,
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      admission: {
        allowNull: false,
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      fromdate: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      todate: {
        allowNull: true,
        type: DataTypes.DATE,
      },
    },
    {
      sequelize,
      modelName: 'admissionformsetting',
      tableName: 'admissionformsettings',
    }
  );

  return admissionformsetting;
};
