import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Chapters', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    chapter_name: DataTypes.STRING,
    class_id: DataTypes.INTEGER,
    term_id: DataTypes.INTEGER,
    division_id: DataTypes.INTEGER,
    subject_id: DataTypes.INTEGER,
    total_lectures: DataTypes.INTEGER,
    added_by: DataTypes.INTEGER,
  }, {
    tableName: 'tbl_chapters',
    timestamps: false
  });
};
