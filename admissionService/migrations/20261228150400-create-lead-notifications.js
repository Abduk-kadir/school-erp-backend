'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('lead_notifications', {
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
      followup_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: {
          model: 'lead_followups',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      user_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: {
          model: 'StaffRegistrations',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      type: {
        allowNull: false,
        type: Sequelize.STRING(50),
      },
      title: {
        allowNull: false,
        type: Sequelize.STRING(255),
      },
      message: {
        allowNull: false,
        type: Sequelize.TEXT,
      },
      scheduled_at: {
        allowNull: false,
        type: Sequelize.DATE,
      },
      sent_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      read_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      status: {
        allowNull: false,
        type: Sequelize.ENUM('Pending', 'Sent', 'Failed'),
        defaultValue: 'Pending',
      },
      created_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
    });

    await queryInterface.addIndex('lead_notifications', ['lead_id'], {
      name: 'idx_lead_notifications_lead_id',
    });
    await queryInterface.addIndex('lead_notifications', ['followup_id'], {
      name: 'idx_lead_notifications_followup_id',
    });
    await queryInterface.addIndex('lead_notifications', ['user_id'], {
      name: 'idx_lead_notifications_user_id',
    });
    await queryInterface.addIndex('lead_notifications', ['status'], {
      name: 'idx_lead_notifications_status',
    });
    await queryInterface.addIndex('lead_notifications', ['scheduled_at'], {
      name: 'idx_lead_notifications_scheduled_at',
    });
    await queryInterface.addIndex('lead_notifications', ['status', 'scheduled_at'], {
      name: 'idx_lead_notifications_status_scheduled_at',
    });
    await queryInterface.addIndex('lead_notifications', ['user_id', 'read_at'], {
      name: 'idx_lead_notifications_user_id_read_at',
    });
    await queryInterface.addIndex('lead_notifications', ['lead_id', 'status'], {
      name: 'idx_lead_notifications_lead_id_status',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('lead_notifications');
  },
};
