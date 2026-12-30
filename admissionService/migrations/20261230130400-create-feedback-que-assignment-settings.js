'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('feedback_que_assignment_settings', {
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
      question_ids: {
        allowNull: false,
        type: Sequelize.TEXT,
        comment: 'Comma-separated feedback question IDs',
      },
      class_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: { model: 'class_masters', key: 'id' },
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
      subject_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: { model: 'Subjects', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      division_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: { model: 'division_masters', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      // The assignment controller reads and writes status even though the
      // reference model omitted the column.
      status: {
        allowNull: false,
        type: Sequelize.STRING(20),
        defaultValue: 'active',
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
    await queryInterface.dropTable('feedback_que_assignment_settings');
  },
};
