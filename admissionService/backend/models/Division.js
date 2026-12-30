import { DataTypes } from 'sequelize';

export default (sequelize) =>
  sequelize.define('Division', {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    division: DataTypes.STRING
  }, {
    tableName: 'tbl_division',
    timestamps: false,
});