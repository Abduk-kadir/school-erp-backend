import { DataTypes } from 'sequelize';

export default function LeadModel(sequelize) {
    return sequelize.define(
        'Lead',
        {
            id: {
                type: DataTypes.BIGINT.UNSIGNED,
                primaryKey: true,
                autoIncrement: true
            },

            lead_no: {
                type: DataTypes.STRING(30),
                allowNull: false,
                unique: true
            },

            enquiry_date: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW
            },

            student_name: {
                type: DataTypes.STRING(200),
                allowNull: false
            },

            date_of_birth: {
                type: DataTypes.DATEONLY,
                allowNull: true
            },

            gender: {
                type: DataTypes.STRING(20),
                allowNull: true
            },

            class_id: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: true
            },

            previous_school: {
                type: DataTypes.STRING(255),
                allowNull: true
            },

            parent_name: {
                type: DataTypes.STRING(200),
                allowNull: false
            },

            parent_relation: {
                type: DataTypes.STRING(50),
                allowNull: true
            },

            mobile: {
                type: DataTypes.STRING(20),
                allowNull: false
            },

            alternate_mobile: {
                type: DataTypes.STRING(20),
                allowNull: true
            },

            whatsapp: {
                type: DataTypes.STRING(20),
                allowNull: true
            },
            
            mother_mobile: {
                type: DataTypes.STRING(20),
                allowNull: false
            },

            mother_whatsapp: {
                type: DataTypes.STRING(20),
                allowNull: true
            },

            email: {
                type: DataTypes.STRING(150),
                allowNull: true
            },

            address: {
                type: DataTypes.TEXT,
                allowNull: true
            },

            city: {
                type: DataTypes.STRING(100),
                allowNull: true
            },

            lead_source_id: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: true
            },
            status_id: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: false,
                defaultValue: 1
            },
            priority: {
                type: DataTypes.ENUM(
                    'Low',
                    'Medium',
                    'High'
                ),
                allowNull: false,
                defaultValue: 'Medium'
            },

            counselor_id: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: true
            },

            first_contact_at: {
                type: DataTypes.DATE,
                allowNull: true
            },

            last_contact_at: {
                type: DataTypes.DATE,
                allowNull: true
            },

            next_followup_at: {
                type: DataTypes.DATE,
                allowNull: true
            },

            campus_visit_at: {
                type: DataTypes.DATE,
                allowNull: true
            },

            application_no: {
                type: DataTypes.STRING(50),
                allowNull: true
            },

            admission_status: {
                type: DataTypes.STRING(30),
                allowNull: true
            },

            admission_date: {
                type: DataTypes.DATE,
                allowNull: true
            },

            lost_reason: {
                type: DataTypes.STRING(255),
                allowNull: true
            },

            remarks: {
                type: DataTypes.TEXT,
                allowNull: true
            },

            created_by: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: true
            },

            created_at: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW
            },

            updated_by: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: true
            },

            updated_at: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW
            }
        },
        {
            tableName: 'leads',

            timestamps: true,

            createdAt: 'created_at',
            updatedAt: 'updated_at',

            indexes: [
                {
                    unique: true,
                    fields: ['lead_no']
                },
                {
                    fields: ['mobile']
                },
                {
                    fields: ['alternate_mobile']
                },
                {
                    fields: ['whatsapp']
                },
                {
                    fields: ['email']
                },
                {
                    fields: ['student_name']
                },
                {
                    fields: ['enquiry_date']
                },
                {
                    fields: ['class_id']
                },
                {
                    fields: ['lead_source_id']
                },
                {
                    fields: ['status_id']
                },
                {
                    fields: ['counselor_id']
                },
                {
                    fields: ['priority']
                },
                {
                    fields: ['next_followup_at']
                },
                {
                    fields: ['campus_visit_at']
                },
                {
                    fields: ['admission_status']
                },
                {
                    fields: ['admission_date']
                },
                {
                    fields: ['created_by']
                },
                {
                    fields: ['created_at']
                },
                {
                    fields: [
                        'status_id',
                        'counselor_id'
                    ]
                },
                {
                    fields: [
                        'status_id',
                        'next_followup_at'
                    ]
                },
                {
                    fields: [
                        'counselor_id',
                        'next_followup_at'
                    ]
                },
                {
                    fields: [
                        'class_id',
                        'status_id'
                    ]
                },
                {
                    fields: [
                        'lead_source_id',
                        'status_id'
                    ]
                }
            ]
        }
    );
}