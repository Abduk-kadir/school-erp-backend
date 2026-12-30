import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('TempStudent', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    student_first_name: DataTypes.STRING,
    student_father_name: DataTypes.STRING,
    student_last_name: DataTypes.STRING,
    roll_no: DataTypes.STRING,
    photo: DataTypes.STRING,
    regi_id: DataTypes.STRING,
    course_applied: DataTypes.INTEGER,
    division: DataTypes.INTEGER,
    address: DataTypes.TEXT,
    mobile_no: DataTypes.STRING,
    blood_group: DataTypes.STRING,
    date_of_birth: DataTypes.DATE,
    rfid: DataTypes.STRING,
    email: DataTypes.STRING,
    password: DataTypes.STRING,
    registration_flag: DataTypes.INTEGER,
    form_steps_flag: DataTypes.INTEGER
  }, {
    tableName: 'tbl_temp_personal_info',
    timestamps: false
  });
};
