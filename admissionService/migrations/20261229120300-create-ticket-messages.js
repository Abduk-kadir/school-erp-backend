'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const fileColumns = (no) => ({
      [`file${no}`]: {
        allowNull: true,
        type: Sequelize.STRING(255),
      },
      [`file${no}_original_name`]: {
        allowNull: true,
        type: Sequelize.STRING(255),
      },
      // 100 chars so docx/xlsx MIME types fit.
      [`file${no}_type`]: {
        allowNull: true,
        type: Sequelize.STRING(100),
      },
    });

    await queryInterface.createTable('ticket_messages', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      ticket_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: {
          model: 'tickets',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      sender_type: {
        allowNull: false,
        type: Sequelize.ENUM('Student', 'Teacher', 'Admin', 'Staff'),
      },
      // Polymorphic (staff or student id depending on sender_type): no foreign key.
      sender_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
      },
      message: {
        allowNull: false,
        type: Sequelize.TEXT,
      },
      ...fileColumns(1),
      ...fileColumns(2),
      ...fileColumns(3),
      created_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('ticket_messages');
  },
};
