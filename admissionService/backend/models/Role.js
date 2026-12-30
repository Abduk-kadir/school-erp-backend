import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Role', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    role: DataTypes.STRING
  }, {
    tableName: 'tbl_role',
    timestamps: false
  });
};
