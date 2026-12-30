import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Department', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    department_name: DataTypes.STRING,
  }, {
    tableName: 'tbl_department',
    timestamps: false
  });
};
