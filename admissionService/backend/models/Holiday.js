import { DataTypes } from 'sequelize';

export default (sequelize) =>
  sequelize.define('Holiday', {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    remark: DataTypes.STRING,
    date: DataTypes.DATE,
    class_id: DataTypes.STRING, // comma separated class ids in your DB
  }, {
    tableName: 'tbl_holidays',
    timestamps: false,
  });