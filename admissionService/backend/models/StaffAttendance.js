import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('StaffAttendance', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    staff_id: { type: DataTypes.STRING },
    DateOfTransaction: { type: DataTypes.DATE, allowNull: false }
  }, {
    tableName: 'tbl_staff_attendance',
    timestamps: false
  });
};