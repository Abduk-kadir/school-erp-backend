'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('feedback_forms', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      feedback_name: {
        allowNull: false,
        type: Sequelize.STRING(200),
      },
      description: {
        allowNull: true,
        type: Sequelize.TEXT,
      },
      feedback_type: {
        allowNull: false,
        type: Sequelize.ENUM('Teacher', 'Student', 'Parent'),
      },
      start_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      end_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      status: {
        allowNull: false,
        type: Sequelize.ENUM('draft', 'published', 'closed', 'archived'),
        defaultValue: 'draft',
      },
      number_of_que_per_page: {
        allowNull: false,
        type: Sequelize.SMALLINT.UNSIGNED,
        defaultValue: 5,
      },
      created_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
      updated_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('feedback_forms');
  },
};
