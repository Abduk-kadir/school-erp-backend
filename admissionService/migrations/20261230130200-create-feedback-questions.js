'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('feedback_questions', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      question_text: {
        allowNull: false,
        type: Sequelize.TEXT,
      },
      question_type: {
        allowNull: false,
        type: Sequelize.ENUM('single_choice', 'multiple_choice', 'text'),
      },
      is_compulsory: {
        allowNull: false,
        type: Sequelize.TINYINT,
        defaultValue: 1,
      },
      order_by: {
        allowNull: false,
        type: Sequelize.INTEGER.UNSIGNED,
        defaultValue: 0,
      },
      category_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: { model: 'feedback_category', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      min_selections: {
        allowNull: true,
        type: Sequelize.SMALLINT.UNSIGNED,
      },
      max_selections: {
        allowNull: true,
        type: Sequelize.SMALLINT.UNSIGNED,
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
    await queryInterface.dropTable('feedback_questions');
  },
};
