'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class chapter extends Model {
    static associate(models) {
      chapter.belongsTo(models.class_master, {
        foreignKey: 'class_id',
        as: 'Class',
      });
      chapter.belongsTo(models.term, {
        foreignKey: 'term_id',
        as: 'Term',
      });
      chapter.belongsTo(models.division_master, {
        foreignKey: 'division_id',
        as: 'Division',
      });
      chapter.belongsTo(models.Subject, {
        foreignKey: 'subject_id',
        as: 'subject',
      });
      chapter.belongsTo(models.StaffRegistration, {
        foreignKey: 'added_by',
        as: 'addedByStaff',
      });
      chapter.hasMany(models.topic, {
        foreignKey: 'chapter_id',
        as: 'topics',
      });
      chapter.hasMany(models.lecture, {
        foreignKey: 'chapter_id',
        as: 'lectures',
      });
    }
  }

  chapter.init(
    {
      chapter_name: DataTypes.STRING,
      class_id: DataTypes.INTEGER,
      term_id: DataTypes.INTEGER,
      division_id: DataTypes.INTEGER,
      subject_id: DataTypes.INTEGER,
      total_lectures: DataTypes.INTEGER,
      added_by: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: 'chapter',
      tableName: 'chapters',
    }
  );

  return chapter;
};
