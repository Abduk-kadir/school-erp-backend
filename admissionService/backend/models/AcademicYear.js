import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('AcademicYear', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    academic_year_name: { type: DataTypes.STRING },
    status: DataTypes.STRING
  }, {
    tableName: 'tbl_academic_year',
    timestamps: false
  });
};