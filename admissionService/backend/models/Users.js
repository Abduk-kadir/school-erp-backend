import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Users', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    first_name: DataTypes.STRING,
    last_name: DataTypes.STRING,
    email: DataTypes.STRING,
    phone: DataTypes.STRING,
    password: DataTypes.STRING,
    photo: DataTypes.STRING,
    role: DataTypes.INTEGER,
    last_login: DataTypes.DATE,
  }, {
    tableName: 'tbl_users',
    timestamps: false
  });
};
