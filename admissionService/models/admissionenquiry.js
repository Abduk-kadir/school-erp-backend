'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class admission_enquiry extends Model {
    static associate(models) {
      // std holds the class master id
      admission_enquiry.belongsTo(models.class_master, {
        foreignKey: 'std',
        as: 'classInfo',
      });
    }
  }

  admission_enquiry.init(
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
      message: {
        type: DataTypes.STRING(500),
        allowNull: true,
      },
      enquiry_status: {
        type: DataTypes.ENUM('New', 'Contacted', 'Visited', 'Admitted', 'Rejected'),
        allowNull: false,
        defaultValue: 'New',
      },
    },
    {
      sequelize,
      modelName: 'admission_enquiry',
      tableName: 'admission_enquiries',
    }
  );

  return admission_enquiry;
};
