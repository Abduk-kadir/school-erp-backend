'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('lead_followups', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      lead_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: {
          model: 'leads',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      followup_at: {
        allowNull: false,
        type: Sequelize.DATE,
      },
      type: {
        allowNull: false,
        type: Sequelize.ENUM('Call', 'WhatsApp', 'Email', 'Visit'),
        defaultValue: 'Call',
      },
      counselor_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: {
          model: 'StaffRegistrations',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      status: {
        allowNull: false,
        type: Sequelize.ENUM('Pending', 'Completed', 'Cancelled'),
        defaultValue: 'Pending',
      },
      discussion: {
        allowNull: true,
        type: Sequelize.TEXT,
      },
      response: {
        allowNull: true,
        type: Sequelize.TEXT,
      },
      next_followup_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      completed_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      created_by: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: {
          model: 'StaffRegistrations',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      created_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
    });

    await queryInterface.addIndex('lead_followups', ['lead_id'], {
      name: 'idx_lead_followups_lead_id',
    });
    await queryInterface.addIndex('lead_followups', ['followup_at'], {
      name: 'idx_lead_followups_followup_at',
    });
    await queryInterface.addIndex('lead_followups', ['next_followup_at'], {
      name: 'idx_lead_followups_next_followup_at',
    });
    await queryInterface.addIndex('lead_followups', ['counselor_id'], {
      name: 'idx_lead_followups_counselor_id',
    });
    await queryInterface.addIndex('lead_followups', ['status'], {
      name: 'idx_lead_followups_status',
    });
    await queryInterface.addIndex('lead_followups', ['lead_id', 'status'], {
      name: 'idx_lead_followups_lead_id_status',
    });
    await queryInterface.addIndex('lead_followups', ['status', 'followup_at'], {
      name: 'idx_lead_followups_status_followup_at',
    });
    await queryInterface.addIndex('lead_followups', ['counselor_id', 'status', 'followup_at'], {
      name: 'idx_lead_followups_counselor_id_status_followup_at',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('lead_followups');
  },
};
