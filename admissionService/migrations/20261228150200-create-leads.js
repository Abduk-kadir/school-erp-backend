'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('leads', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      lead_no: {
        allowNull: false,
        type: Sequelize.STRING(30),
      },
      enquiry_date: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
      student_name: {
        allowNull: false,
        type: Sequelize.STRING(200),
      },
      date_of_birth: {
        allowNull: true,
        type: Sequelize.DATEONLY,
      },
      gender: {
        allowNull: true,
        type: Sequelize.STRING(20),
      },
      class_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: {
          model: 'class_masters',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      previous_school: {
        allowNull: true,
        type: Sequelize.STRING(255),
      },
      parent_name: {
        allowNull: false,
        type: Sequelize.STRING(200),
      },
      parent_relation: {
        allowNull: true,
        type: Sequelize.STRING(50),
      },
      mobile: {
        allowNull: false,
        type: Sequelize.STRING(20),
      },
      alternate_mobile: {
        allowNull: true,
        type: Sequelize.STRING(20),
      },
      whatsapp: {
        allowNull: true,
        type: Sequelize.STRING(20),
      },
      mother_mobile: {
        allowNull: false,
        type: Sequelize.STRING(20),
      },
      mother_whatsapp: {
        allowNull: true,
        type: Sequelize.STRING(20),
      },
      email: {
        allowNull: true,
        type: Sequelize.STRING(150),
      },
      address: {
        allowNull: true,
        type: Sequelize.TEXT,
      },
      city: {
        allowNull: true,
        type: Sequelize.STRING(100),
      },
      lead_source_id: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: {
          model: 'lead_sources',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      status_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        defaultValue: 1,
        references: {
          model: 'lead_statuses',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      priority: {
        allowNull: false,
        type: Sequelize.ENUM('Low', 'Medium', 'High'),
        defaultValue: 'Medium',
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
      first_contact_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      last_contact_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      next_followup_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      campus_visit_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      application_no: {
        allowNull: true,
        type: Sequelize.STRING(50),
      },
      admission_status: {
        allowNull: true,
        type: Sequelize.STRING(30),
      },
      admission_date: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      lost_reason: {
        allowNull: true,
        type: Sequelize.STRING(255),
      },
      remarks: {
        allowNull: true,
        type: Sequelize.TEXT,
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
      updated_by: {
        allowNull: true,
        type: Sequelize.INTEGER,
        references: {
          model: 'StaffRegistrations',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      updated_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
    });

    await queryInterface.addIndex('leads', ['lead_no'], {
      name: 'uq_leads_lead_no',
      unique: true,
    });
    await queryInterface.addIndex('leads', ['mobile'], {
      name: 'idx_leads_mobile',
    });
    await queryInterface.addIndex('leads', ['alternate_mobile'], {
      name: 'idx_leads_alternate_mobile',
    });
    await queryInterface.addIndex('leads', ['whatsapp'], {
      name: 'idx_leads_whatsapp',
    });
    await queryInterface.addIndex('leads', ['email'], {
      name: 'idx_leads_email',
    });
    await queryInterface.addIndex('leads', ['student_name'], {
      name: 'idx_leads_student_name',
    });
    await queryInterface.addIndex('leads', ['enquiry_date'], {
      name: 'idx_leads_enquiry_date',
    });
    await queryInterface.addIndex('leads', ['class_id'], {
      name: 'idx_leads_class_id',
    });
    await queryInterface.addIndex('leads', ['lead_source_id'], {
      name: 'idx_leads_lead_source_id',
    });
    await queryInterface.addIndex('leads', ['status_id'], {
      name: 'idx_leads_status_id',
    });
    await queryInterface.addIndex('leads', ['counselor_id'], {
      name: 'idx_leads_counselor_id',
    });
    await queryInterface.addIndex('leads', ['priority'], {
      name: 'idx_leads_priority',
    });
    await queryInterface.addIndex('leads', ['next_followup_at'], {
      name: 'idx_leads_next_followup_at',
    });
    await queryInterface.addIndex('leads', ['campus_visit_at'], {
      name: 'idx_leads_campus_visit_at',
    });
    await queryInterface.addIndex('leads', ['admission_status'], {
      name: 'idx_leads_admission_status',
    });
    await queryInterface.addIndex('leads', ['admission_date'], {
      name: 'idx_leads_admission_date',
    });
    await queryInterface.addIndex('leads', ['created_by'], {
      name: 'idx_leads_created_by',
    });
    await queryInterface.addIndex('leads', ['created_at'], {
      name: 'idx_leads_created_at',
    });
    await queryInterface.addIndex('leads', ['status_id', 'counselor_id'], {
      name: 'idx_leads_status_id_counselor_id',
    });
    await queryInterface.addIndex('leads', ['status_id', 'next_followup_at'], {
      name: 'idx_leads_status_id_next_followup_at',
    });
    await queryInterface.addIndex('leads', ['counselor_id', 'next_followup_at'], {
      name: 'idx_leads_counselor_id_next_followup_at',
    });
    await queryInterface.addIndex('leads', ['class_id', 'status_id'], {
      name: 'idx_leads_class_id_status_id',
    });
    await queryInterface.addIndex('leads', ['lead_source_id', 'status_id'], {
      name: 'idx_leads_lead_source_id_status_id',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('leads');
  },
};
