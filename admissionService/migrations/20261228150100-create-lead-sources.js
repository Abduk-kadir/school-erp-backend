'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('lead_sources', {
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

    await queryInterface.addIndex('lead_sources', ['code'], {
      name: 'uq_lead_sources_code',
      unique: true,
    });
    await queryInterface.addIndex('lead_sources', ['status', 'display_order'], {
      name: 'idx_lead_sources_status_display_order',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('lead_sources');
  },
};
