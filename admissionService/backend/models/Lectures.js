import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Lectures', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    class_id: DataTypes.INTEGER,
    chapter_id: DataTypes.INTEGER,
    term_id: DataTypes.INTEGER,
    division_id: DataTypes.INTEGER,
    subject_id: DataTypes.INTEGER,
    teacher_id: DataTypes.INTEGER,
  }, {
    tableName: 'tbl_lectures',
    timestamps: false
  });
};
