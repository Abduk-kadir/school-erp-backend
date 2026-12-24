'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('contact_enquiries', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      contact_no: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },
      email: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      message: {
        type: Sequelize.STRING(500),
        allowNull: false,
      },
      enquiry_status: {
        type: Sequelize.ENUM('New', 'Contacted', 'Resolved', 'Closed'),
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

    await queryInterface.addIndex('contact_enquiries', ['enquiry_status'], {
      name: 'idx_contact_enquiries_enquiry_status',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('contact_enquiries');
  },
};
