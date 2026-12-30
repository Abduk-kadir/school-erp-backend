import { DataTypes } from 'sequelize';

export default function LeadNotificationModel(sequelize) {
    return sequelize.define(
        'LeadNotification',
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

            followup_id: {
                type: DataTypes.BIGINT.UNSIGNED,
                allowNull: true
            },

            user_id: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: false
            },

            type: {
                type: DataTypes.STRING(50),
                allowNull: false
            },

            title: {
                type: DataTypes.STRING(255),
                allowNull: false
            },

            message: {
                type: DataTypes.TEXT,
                allowNull: false
            },

            scheduled_at: {
                type: DataTypes.DATE,
                allowNull: false
            },

            sent_at: {
                type: DataTypes.DATE,
                allowNull: true
            },

            read_at: {
                type: DataTypes.DATE,
                allowNull: true
            },

            status: {
                type: DataTypes.ENUM(
                    'Pending',
                    'Sent',
                    'Failed'
                ),
                allowNull: false,
                defaultValue: 'Pending'
            },

            created_at: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW
            }
        },
        {
            tableName: 'lead_notifications',

            timestamps: false,

            indexes: [
                {
                    fields: ['lead_id']
                },
                {
                    fields: ['followup_id']
                },
                {
                    fields: ['user_id']
                },
                {
                    fields: ['status']
                },
                {
                    fields: ['scheduled_at']
                },
                {
                    fields: [
                        'status',
                        'scheduled_at'
                    ]
                },
                {
                    fields: [
                        'user_id',
                        'read_at'
                    ]
                },
                {
                    fields: [
                        'lead_id',
                        'status'
                    ]
                }
            ]
        }
    );
}