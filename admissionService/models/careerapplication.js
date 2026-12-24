'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class career_application extends Model {
    static associate() {}
  }

  career_application.init(
    {
      application_no: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      post_applying_for: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      candidate_name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      age: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      country_code: {
        type: DataTypes.STRING(8),
        allowNull: false,
        defaultValue: '+91',
      },
      phone_number: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      email: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      residential_address: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      experience: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      qualifications: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      subjects: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      classes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      achievements: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      about_yourself: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      resume_original_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      resume_file_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      resume_file_path: {
        type: DataTypes.STRING(500),
        allowNull: false,
      },
      resume_mime_type: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      resume_file_size: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      application_status: {
        type: DataTypes.ENUM('New', 'Reviewed', 'Shortlisted', 'Rejected', 'Selected'),
        allowNull: false,
        defaultValue: 'New',
      },
    },
    {
      sequelize,
      modelName: 'career_application',
      tableName: 'career_applications',
    }
  );

  return career_application;
};
