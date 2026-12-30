'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('feedback_options', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      que_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: { model: 'feedback_questions', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      opt_label: {
        allowNull: true,
        type: Sequelize.STRING(20),
      },
      opt_text: {
        allowNull: false,
        type: Sequelize.STRING(500),
      },
      option_order: {
        allowNull: false,
        type: Sequelize.INTEGER.UNSIGNED,
        defaultValue: 0,
      },
      is_active: {
        allowNull: false,
        type: Sequelize.TINYINT,
        defaultValue: 1,
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('feedback_options');
  },
};
