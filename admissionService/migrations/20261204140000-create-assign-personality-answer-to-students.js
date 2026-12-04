'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('assign_personality_answer_to_students', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      exam_scheme_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'exam_schemes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      reg_no: {
        type: Sequelize.BIGINT,
        allowNull: false,
      },
      question_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'personality_questions', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      answer_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'personality_answers', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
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

    await queryInterface.addIndex('assign_personality_answer_to_students', {
      fields: ['exam_scheme_id', 'reg_no', 'question_id'],
      unique: true,
      name: 'uk_assign_personality_answer_scheme_reg_question',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('assign_personality_answer_to_students');
  },
};
