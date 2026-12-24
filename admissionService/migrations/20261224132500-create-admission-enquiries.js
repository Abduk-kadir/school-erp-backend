'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('admission_enquiries', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      first_name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      last_name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      // class master id
      std: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'class_masters', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      father_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      father_contact: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },
      mother_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      mother_contact: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },
      message: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      enquiry_status: {
        type: Sequelize.ENUM('New', 'Contacted', 'Visited', 'Admitted', 'Rejected'),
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

    await queryInterface.addIndex('admission_enquiries', ['std'], {
      name: 'idx_admission_enquiries_std',
    });
    await queryInterface.addIndex('admission_enquiries', ['enquiry_status'], {
      name: 'idx_admission_enquiries_enquiry_status',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('admission_enquiries');
  },
};
