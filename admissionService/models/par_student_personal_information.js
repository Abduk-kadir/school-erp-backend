'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class par_student_personal_information extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      par_student_personal_information.belongsTo(models.FeeGroup, {
        foreignKey: 'feegroupid',
        as: 'feeGroup'
      });
      par_student_personal_information.hasMany(models.FeeCollection, { foreignKey: 'reg_no', as: 'FeeCollection' });

      par_student_personal_information.hasMany(models.FeeRecordMonthly, {
        foreignKey: 'reg_no',
        sourceKey: 'reg_no',
        as: 'feeRecords'
      });

      par_student_personal_information.hasMany(models.FineAssigned, {
        foreignKey: 'student_reg_no',
        sourceKey: 'reg_no',
        as: 'fineAssignments',
      });
      par_student_personal_information.belongsTo(models.studenttype, {
        foreignKey: 'student_type',
        as: 'studenttypeInfo',
      });
      par_student_personal_information.belongsTo(models.class_master, {
        foreignKey: 'class',
        targetKey: 'id',
        as: 'classInfo',
      });
      par_student_personal_information.belongsTo(models.division_master, {
        foreignKey: 'division',
        targetKey: 'id',
        as: 'divisionInfo',
      });
    }
  }
  par_student_personal_information.init({
    reg_no: DataTypes.BIGINT,
    email:DataTypes.STRING,
    first_name: DataTypes.STRING,
    last_name: DataTypes.STRING,
    father_name: DataTypes.STRING,
    mother_name: DataTypes.STRING,
    student_type: DataTypes.INTEGER,
    cast:DataTypes.INTEGER,
    gender: DataTypes.INTEGER,
    class: DataTypes.INTEGER,
    feegroupid: DataTypes.INTEGER,
    division: DataTypes.INTEGER,
    contact_number: DataTypes.STRING,
    contact_number_second:DataTypes.STRING,
    rfid: DataTypes.STRING,
    password: DataTypes.STRING,
    dob: DataTypes.STRING,
    blood_groop: DataTypes.STRING,
    rollnumber:DataTypes.INTEGER,
    address:DataTypes.STRING,
    mother_tongue:DataTypes.STRING,
    adharno:DataTypes.STRING,
    apparid:DataTypes.STRING,
    grno:DataTypes.BIGINT,
    photo_url: DataTypes.STRING,
    admission_date:DataTypes.DATEONLY,
    religion: DataTypes.STRING,
    nationality: DataTypes.STRING,
    pen_number: DataTypes.STRING,
    placeofbirth: DataTypes.STRING,
    name: DataTypes.STRING,
    subcaste: DataTypes.STRING,
  }, {
    sequelize,
    modelName: 'par_student_personal_information',
  });
  return par_student_personal_information;
};