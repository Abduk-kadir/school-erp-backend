'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class StaffRegistration extends Model {
    static associate(models) {
      StaffRegistration.belongsTo(models.department, {
        foreignKey: 'departmentid',
        as: 'departmentInfo',
      });
      StaffRegistration.belongsTo(models.designation, {
        foreignKey: 'designationid',
        as: 'designationInfo',
      });
      StaffRegistration.belongsTo(models.title, {
        foreignKey: 'title',
        as: 'titleInfo',
      });
      StaffRegistration.belongsTo(models.Role, {
        foreignKey: 'role_id',
        as: 'roleInfo',
      });
      StaffRegistration.belongsTo(models.class_master, {
        foreignKey: 'assignclass',
        as: 'assignClassInfo',
      });
      StaffRegistration.belongsTo(models.division_master, {
        foreignKey: 'assigndivision',
        as: 'assignDivisionInfo',
      });
    }
  }

  StaffRegistration.init(
    {
      surname: DataTypes.STRING,
      firstname: DataTypes.STRING,
      mother_name: DataTypes.STRING,
      father_name: DataTypes.STRING,
      title: DataTypes.INTEGER,
      dob: DataTypes.DATEONLY,
      gender: DataTypes.STRING,
      email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
      },
      mobile_number: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
      },
      departmentid: DataTypes.INTEGER,
      designationid: DataTypes.INTEGER,
      userType: DataTypes.STRING,
      role_id: DataTypes.INTEGER,
      assignclass: DataTypes.INTEGER,
      assigndivision: DataTypes.INTEGER,
      address: DataTypes.TEXT,
      date_of_join: DataTypes.DATEONLY,
      emergency_contact_number: DataTypes.STRING,
      password: {
        type: DataTypes.STRING,
        allowNull: false
      },
      staff_photo: DataTypes.STRING,
      staff_sig_photo: DataTypes.STRING,
      rfid: DataTypes.STRING
    },
    {
      sequelize,
      modelName: 'StaffRegistration'
    }
  );

  return StaffRegistration;
};
