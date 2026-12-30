import { DataTypes } from 'sequelize';

export default (sequelize) =>
  sequelize.define('Page', {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    images: DataTypes.STRING,
    title: DataTypes.STRING,
    content: DataTypes.TEXT,
    link: DataTypes.STRING,
  }, {
    tableName: 'tbl_pages',
    timestamps: false,
  });