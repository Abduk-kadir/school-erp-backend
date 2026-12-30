import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Term', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    term: DataTypes.STRING,
    class_ids: DataTypes.STRING,
  }, {
    tableName: 'tbl_subject_term',
    timestamps: false
  });
};
