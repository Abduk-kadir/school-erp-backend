'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('visitors', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      fullname: {
        type: Sequelize.STRING,
      },
      company_name: {
        type: Sequelize.STRING,
      },
      mobile_no: {
        type: Sequelize.STRING,
      },
      email_id: {
        type: Sequelize.STRING,
      },
      address: {
        type: Sequelize.TEXT,
      },
      added_by: {
        type: Sequelize.INTEGER,
        references: {
          model: 'StaffRegistrations',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      otp: {
        type: Sequelize.STRING,
      },
      photo: {
        type: Sequelize.STRING,
      },
      verification_flag: {
        type: Sequelize.TINYINT,
        defaultValue: 0,
      },
      created: {
        type: Sequelize.DATE,
      },
      modified: {
        type: Sequelize.DATE,
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('visitors');
  },
};
