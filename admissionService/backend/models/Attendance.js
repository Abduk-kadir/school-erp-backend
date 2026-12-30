import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Attendance', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    regi_id: { type: DataTypes.STRING },
    DateOfTransaction: { type: DataTypes.DATE, allowNull: false },
    date:{ type: DataTypes.DATE, allowNull: false }
  }, {
    tableName: 'tbl_attendance',
    timestamps: false
  });
};