'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class lead extends Model {
    static associate(models) {
      lead.belongsTo(models.class_master, {
        foreignKey: 'class_id',
        as: 'applyingClass',
      });
      models.class_master.hasMany(lead, {
        foreignKey: 'class_id',
        as: 'leads',
      });
      lead.belongsTo(models.StaffRegistration, {
        foreignKey: 'counselor_id',
        as: 'counselor',
      });
      models.StaffRegistration.hasMany(lead, {
        foreignKey: 'counselor_id',
        as: 'assignedLeads',
      });
      lead.belongsTo(models.StaffRegistration, {
        foreignKey: 'created_by',
        as: 'createdBy',
      });
      lead.belongsTo(models.StaffRegistration, {
        foreignKey: 'updated_by',
        as: 'updatedBy',
      });
      lead.belongsTo(models.lead_status, {
        foreignKey: 'status_id',
        as: 'status',
      });
      lead.belongsTo(models.lead_source, {
        foreignKey: 'lead_source_id',
        as: 'source',
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      });
      lead.hasMany(models.lead_followup, {
        foreignKey: 'lead_id',
        as: 'followups',
      });
      lead.hasMany(models.lead_notification, {
        foreignKey: 'lead_id',
        as: 'notifications',
      });
    }
  }

  lead.init(
    {
      lead_no: {
        unique: 'uq_leads_lead_no',
        allowNull: false,
        type: DataTypes.STRING(30),
      },
      enquiry_date: {
        allowNull: false,
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
      },
      student_name: {
        allowNull: false,
        type: DataTypes.STRING(200),
      },
      date_of_birth: {
        allowNull: true,
        type: DataTypes.DATEONLY,
      },
      gender: {
        allowNull: true,
        type: DataTypes.STRING(20),
      },
      class_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      previous_school: {
        allowNull: true,
        type: DataTypes.STRING(255),
      },
      parent_name: {
        allowNull: false,
        type: DataTypes.STRING(200),
      },
      parent_relation: {
        allowNull: true,
        type: DataTypes.STRING(50),
      },
      mobile: {
        allowNull: false,
        type: DataTypes.STRING(20),
      },
      alternate_mobile: {
        allowNull: true,
        type: DataTypes.STRING(20),
      },
      whatsapp: {
        allowNull: true,
        type: DataTypes.STRING(20),
      },
      mother_mobile: {
        allowNull: false,
        type: DataTypes.STRING(20),
      },
      mother_whatsapp: {
        allowNull: true,
        type: DataTypes.STRING(20),
      },
      email: {
        allowNull: true,
        type: DataTypes.STRING(150),
      },
      address: {
        allowNull: true,
        type: DataTypes.TEXT,
      },
      city: {
        allowNull: true,
        type: DataTypes.STRING(100),
      },
      lead_source_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      status_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
        defaultValue: 1,
      },
      priority: {
        allowNull: false,
        type: DataTypes.ENUM('Low', 'Medium', 'High'),
        defaultValue: 'Medium',
      },
      counselor_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      first_contact_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      last_contact_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      next_followup_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      campus_visit_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      application_no: {
        allowNull: true,
        type: DataTypes.STRING(50),
      },
      admission_status: {
        allowNull: true,
        type: DataTypes.STRING(30),
      },
      admission_date: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      lost_reason: {
        allowNull: true,
        type: DataTypes.STRING(255),
      },
      remarks: {
        allowNull: true,
        type: DataTypes.TEXT,
      },
      created_by: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      updated_by: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
    },
    {
      sequelize,
      modelName: 'lead',
      tableName: 'leads',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [
        {
          name: 'uq_leads_lead_no',
          unique: true,
          fields: ['lead_no'],
        },
        {
          name: 'idx_leads_mobile',
          fields: ['mobile'],
        },
        {
          name: 'idx_leads_alternate_mobile',
          fields: ['alternate_mobile'],
        },
        {
          name: 'idx_leads_whatsapp',
          fields: ['whatsapp'],
        },
        {
          name: 'idx_leads_email',
          fields: ['email'],
        },
        {
          name: 'idx_leads_student_name',
          fields: ['student_name'],
        },
        {
          name: 'idx_leads_enquiry_date',
          fields: ['enquiry_date'],
        },
        {
          name: 'idx_leads_class_id',
          fields: ['class_id'],
        },
        {
          name: 'idx_leads_lead_source_id',
          fields: ['lead_source_id'],
        },
        {
          name: 'idx_leads_status_id',
          fields: ['status_id'],
        },
        {
          name: 'idx_leads_counselor_id',
          fields: ['counselor_id'],
        },
        {
          name: 'idx_leads_priority',
          fields: ['priority'],
        },
        {
          name: 'idx_leads_next_followup_at',
          fields: ['next_followup_at'],
        },
        {
          name: 'idx_leads_campus_visit_at',
          fields: ['campus_visit_at'],
        },
        {
          name: 'idx_leads_admission_status',
          fields: ['admission_status'],
        },
        {
          name: 'idx_leads_admission_date',
          fields: ['admission_date'],
        },
        {
          name: 'idx_leads_created_by',
          fields: ['created_by'],
        },
        {
          name: 'idx_leads_created_at',
          fields: ['created_at'],
        },
        {
          name: 'idx_leads_status_id_counselor_id',
          fields: ['status_id', 'counselor_id'],
        },
        {
          name: 'idx_leads_status_id_next_followup_at',
          fields: ['status_id', 'next_followup_at'],
        },
        {
          name: 'idx_leads_counselor_id_next_followup_at',
          fields: ['counselor_id', 'next_followup_at'],
        },
        {
          name: 'idx_leads_class_id_status_id',
          fields: ['class_id', 'status_id'],
        },
        {
          name: 'idx_leads_lead_source_id_status_id',
          fields: ['lead_source_id', 'status_id'],
        },
      ],
    }
  );

  return lead;
};
