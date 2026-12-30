import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('AssignClassCompulsarySubjectDetails', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    class_id: { type: DataTypes.INTEGER, primaryKey: true },
    compulsary_subject_ids: { type: DataTypes.TEXT },
    optional_subject_ids: { type: DataTypes.TEXT },
    master_id: { type: DataTypes.INTEGER, primaryKey: true },
  }, {
    tableName: 'tbl_assign_class_compulsary_subject_details',
    timestamps: false
  });
};