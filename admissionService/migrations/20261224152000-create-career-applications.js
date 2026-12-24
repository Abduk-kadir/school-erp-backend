'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('career_applications', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      application_no: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      post_applying_for: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      candidate_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      age: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      country_code: {
        type: Sequelize.STRING(8),
        allowNull: false,
        defaultValue: '+91',
      },
      phone_number: {
        type: Sequelize.STRING(20),
        allowNull: false,
      },
      email: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      residential_address: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      experience: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      qualifications: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      subjects: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      classes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      achievements: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      about_yourself: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      resume_original_name: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      resume_file_name: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      resume_file_path: {
        type: Sequelize.STRING(500),
        allowNull: false,
      },
      resume_mime_type: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      resume_file_size: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      application_status: {
        type: Sequelize.ENUM('New', 'Reviewed', 'Shortlisted', 'Rejected', 'Selected'),
        allowNull: false,
        defaultValue: 'New',
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
    });

    await queryInterface.addIndex('career_applications', ['application_status'], {
      name: 'idx_career_applications_application_status',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('career_applications');
  },
};
