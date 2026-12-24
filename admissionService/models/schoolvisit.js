'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class school_visit extends Model {
    static associate(models) {
      // std holds the class master id
      school_visit.belongsTo(models.class_master, {
        foreignKey: 'std',
        as: 'classInfo',
      });
    }
  }

  school_visit.init(
    {
      first_name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      last_name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      std: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      father_name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      father_contact: {
        type: DataTypes.STRING(10),
        allowNull: false,
      },
      mother_name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      mother_contact: {
        type: DataTypes.STRING(10),
        allowNull: false,
      },
      visit_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      message: {
        type: DataTypes.STRING(500),
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: 'school_visit',
      tableName: 'school_visits',
    }
  );

  return school_visit;
};
