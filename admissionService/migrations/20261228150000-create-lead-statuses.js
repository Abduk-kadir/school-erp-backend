'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('lead_statuses', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      name: {
        allowNull: false,
        type: Sequelize.STRING(100),
      },
      code: {
        allowNull: false,
        type: Sequelize.STRING(50),
      },
      display_order: {
        allowNull: false,
        type: Sequelize.INTEGER.UNSIGNED,
        defaultValue: 0,
      },
      status: {
        allowNull: false,
        type: Sequelize.TINYINT.UNSIGNED,
        defaultValue: 1,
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

    await queryInterface.addIndex('lead_statuses', ['code'], {
      name: 'uq_lead_statuses_code',
      unique: true,
    });
    await queryInterface.addIndex('lead_statuses', ['status', 'display_order'], {
      name: 'idx_lead_statuses_status_display_order',
    });

    const now = new Date();
    await queryInterface.bulkInsert('lead_statuses', [
      { id: 1, name: 'New', code: 'NEW', display_order: 1, status: 1, created_at: now, updated_at: now },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('lead_statuses');
  },
};
