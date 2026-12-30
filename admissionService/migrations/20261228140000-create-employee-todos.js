'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('employee_todos', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      message: {
        allowNull: false,
        type: Sequelize.TEXT,
      },
      datetime: {
        allowNull: false,
        type: Sequelize.DATE,
      },
      added_by: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: {
          model: 'StaffRegistrations',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      created: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
      modified: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
    });

    await queryInterface.addIndex('employee_todos', ['added_by'], {
      name: 'idx_todo_added_by',
    });
    await queryInterface.addIndex('employee_todos', ['datetime'], {
      name: 'idx_todo_datetime',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('employee_todos');
  },
};
