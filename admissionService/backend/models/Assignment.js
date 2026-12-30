import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Assignment', {
    assignment_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    class_id: { type: DataTypes.INTEGER },
    division_id: { type: DataTypes.BIGINT },
    subject_id: { type: DataTypes.INTEGER },
    added_by: { type: DataTypes.INTEGER },
    added_datetime: { type: DataTypes.DATE }
  }, {
    tableName: 'tbl_assignment',
    timestamps: false
  });
};