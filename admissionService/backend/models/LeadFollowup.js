import { DataTypes } from 'sequelize';

export default function LeadFollowupModel(sequelize) {
    return sequelize.define(
        'LeadFollowup',
        {
            id: {
                type: DataTypes.BIGINT.UNSIGNED,
                primaryKey: true,
                autoIncrement: true
            },

            lead_id: {
                type: DataTypes.BIGINT.UNSIGNED,
                allowNull: false
            },

            followup_at: {
                type: DataTypes.DATE,
                allowNull: false
            },

            type: {
                type: DataTypes.ENUM(
                    'Call',
                    'WhatsApp',
                    'Email',
                    'Visit'
                ),
                allowNull: false,
                defaultValue: 'Call'
            },

            counselor_id: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: true
            },

            status: {
                type: DataTypes.ENUM(
                    'Pending',
                    'Completed',
                    'Cancelled'
                ),
                allowNull: false,
                defaultValue: 'Pending'
            },

            discussion: {
                type: DataTypes.TEXT,
                allowNull: true
            },

            response: {
                type: DataTypes.TEXT,
                allowNull: true
            },

            next_followup_at: {
                type: DataTypes.DATE,
                allowNull: true
            },

            completed_at: {
                type: DataTypes.DATE,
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
            }
        },
        {
            tableName: 'lead_followups',

            timestamps: false,

            indexes: [
                {
                    fields: ['lead_id']
                },
                {
                    fields: ['followup_at']
                },
                {
                    fields: ['next_followup_at']
                },
                {
                    fields: ['counselor_id']
                },
                {
                    fields: ['status']
                },
                {
                    fields: [
                        'lead_id',
                        'status'
                    ]
                },
                {
                    fields: [
                        'status',
                        'followup_at'
                    ]
                },
                {
                    fields: [
                        'counselor_id',
                        'status',
                        'followup_at'
                    ]
                }
            ]
        }
    );
}