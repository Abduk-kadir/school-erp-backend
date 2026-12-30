import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('TimeTable', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    class_id: { type: DataTypes.INTEGER },
    division_id: { type: DataTypes.STRING },
    added_by: { type: DataTypes.INTEGER },
    added_datetime: { type: DataTypes.DATE }
  }, {
    tableName: 'tbl_time_table',
    timestamps: false
  });
};