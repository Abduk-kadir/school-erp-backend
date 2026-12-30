import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('UserDetails', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: DataTypes.INTEGER,
    department: DataTypes.INTEGER,
    designation: DataTypes.INTEGER,
    address: DataTypes.STRING,
  }, {
    tableName: 'tbl_user_details',
    timestamps: false
  });
};
