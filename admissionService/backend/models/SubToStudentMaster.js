import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('SubToStudentMaster', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    std_id: { type: DataTypes.INTEGER },
    opt_sub_ids: { type: DataTypes.TEXT },
    comp_sub_ids: { type: DataTypes.TEXT }
  }, {
    tableName: 'tbl_sub_to_student_master',
    timestamps: false
  });
};