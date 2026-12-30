import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Communication', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    message: { type: DataTypes.TEXT },
    image: { type: DataTypes.STRING },
    class: { type: DataTypes.INTEGER },
    division: { type: DataTypes.STRING },
    added_by: { type: DataTypes.INTEGER },
    added_date: { type: DataTypes.DATE }
  }, {
    tableName: 'tbl_communication',
    timestamps: false
  });
};