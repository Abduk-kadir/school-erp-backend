'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class personality_answer extends Model {
    static associate(models) {
      personality_answer.belongsTo(models.class_master, {
        foreignKey: 'class_id',
        as: 'classInfo',
      });
    }
  }

  personality_answer.init(
    {
      answer: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      class_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      sequence: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: 'personality_answer',
      tableName: 'personality_answers',
    }
  );

  return personality_answer;
};
