import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Class', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    class: DataTypes.STRING
  }, {
    tableName: 'tbl_classes',
    timestamps: false
  });
};
