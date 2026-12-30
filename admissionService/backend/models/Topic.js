import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Topic', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    topic_title: DataTypes.STRING,
    chapter_id: DataTypes.INTEGER,
    added_by: DataTypes.INTEGER,
  }, {
    tableName: 'tbl_topics',
    timestamps: false
  });
};
