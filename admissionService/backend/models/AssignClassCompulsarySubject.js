import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('AssignClassCompulsarySubject', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    class_id: { type: DataTypes.BIGINT },
    compulsary_subject_ids: { type: DataTypes.TEXT }
  }, {
    tableName: 'tbl_assign_class_compulsary_subject_mst',
    timestamps: false
  });
};