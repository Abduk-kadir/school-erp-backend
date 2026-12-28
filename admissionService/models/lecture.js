'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class lecture extends Model {
    static associate(models) {
      lecture.belongsTo(models.class_master, {
        foreignKey: 'class_id',
        as: 'Class',
      });
      lecture.belongsTo(models.term, {
        foreignKey: 'term_id',
        as: 'Term',
      });
      lecture.belongsTo(models.division_master, {
        foreignKey: 'division_id',
        as: 'Division',
      });
      lecture.belongsTo(models.Subject, {
        foreignKey: 'subject_id',
        as: 'subject',
      });
      lecture.belongsTo(models.chapter, {
        foreignKey: 'chapter_id',
        as: 'chapterInfo',
      });
      lecture.belongsTo(models.StaffRegistration, {
        foreignKey: 'teacher_id',
        as: 'teacherInfo',
      });
      lecture.hasMany(models.lecture_detail, {
        foreignKey: 'lecture_id',
        as: 'lectureDetails',
      });
    }
  }

  lecture.init(
    {
      class_id: DataTypes.INTEGER,
      chapter_id: DataTypes.INTEGER,
      term_id: DataTypes.INTEGER,
      division_id: DataTypes.INTEGER,
      subject_id: DataTypes.INTEGER,
      teacher_id: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: 'lecture',
      tableName: 'lectures',
    }
  );

  return lecture;
};
