import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Note', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    class_id: { type: DataTypes.INTEGER },
    subject_id: { type: DataTypes.INTEGER },
    added_by: { type: DataTypes.INTEGER },
    added_datetime: { type: DataTypes.DATE }
  }, {
    tableName: 'tbl_note',
    timestamps: false
  });
};