'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('feedback_submissions', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      form_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: { model: 'feedback_forms', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      setting_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: { model: 'feedback_que_assignment_settings', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      student_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: { model: 'par_student_personal_informations', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      teacher_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: { model: 'StaffRegistrations', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      submission_status: {
        allowNull: false,
        type: Sequelize.ENUM('in_progress', 'submitted'),
        defaultValue: 'in_progress',
      },
      started_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      submitted_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('feedback_submissions');
  },
};
