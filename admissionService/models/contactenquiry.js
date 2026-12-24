'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class contact_enquiry extends Model {
    static associate() {}
  }

  contact_enquiry.init(
    {
      name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      contact_no: {
        type: DataTypes.STRING(10),
        allowNull: false,
      },
      email: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      message: {
        type: DataTypes.STRING(500),
        allowNull: false,
      },
      enquiry_status: {
        type: DataTypes.ENUM('New', 'Contacted', 'Resolved', 'Closed'),
        allowNull: false,
        defaultValue: 'New',
      },
    },
    {
      sequelize,
      modelName: 'contact_enquiry',
      tableName: 'contact_enquiries',
    }
  );

  return contact_enquiry;
};
