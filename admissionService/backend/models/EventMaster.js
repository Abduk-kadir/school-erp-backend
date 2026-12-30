import { DataTypes } from 'sequelize';

export default (sequelize) =>
  sequelize.define('EventMaster', {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    date: DataTypes.DATE,
    time: DataTypes.STRING,
    event_name: DataTypes.STRING,
    class_id: DataTypes.INTEGER
  }, {
    tableName: 'tbl_event_master',
    timestamps: false,
  });