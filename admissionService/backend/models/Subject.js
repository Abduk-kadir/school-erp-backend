import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Subject', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    subject_name: DataTypes.STRING
  }, {
    tableName: 'tbl_subject',
    timestamps: false,
  });
};