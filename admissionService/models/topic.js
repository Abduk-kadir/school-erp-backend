'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class topic extends Model {
    static associate(models) {
      topic.belongsTo(models.chapter, {
        foreignKey: 'chapter_id',
        as: 'Chapters',
      });
      topic.belongsTo(models.StaffRegistration, {
        foreignKey: 'added_by',
        as: 'addedByStaff',
      });
    }
  }

  topic.init(
    {
      topic_title: DataTypes.STRING,
      chapter_id: DataTypes.INTEGER,
      added_by: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: 'topic',
      tableName: 'topics',
    }
  );

  return topic;
};
