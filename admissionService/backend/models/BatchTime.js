import { DataTypes } from 'sequelize';

export default (sequelize) =>
  sequelize.define('BatchTime', {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    batch_name: DataTypes.STRING,
    class_id: DataTypes.STRING,
    div_id: DataTypes.STRING,
    contact_person_name: DataTypes.STRING,
    contact_number: DataTypes.STRING,
    class_id: DataTypes.STRING, // comma separated class ids
  }, {
    tableName: 'tbl_batch_time',
    timestamps: false,
  });