import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Designation', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    designation_name: DataTypes.STRING,
  }, {
    tableName: 'tbl_designation',
    timestamps: false
  });
};
