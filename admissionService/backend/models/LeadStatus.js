import { DataTypes } from 'sequelize';

export default function LeadStatusModel(sequelize) {
    return sequelize.define(
        'LeadStatus',
        {
            id: {
                type: DataTypes.INTEGER.UNSIGNED,
                primaryKey: true,
                autoIncrement: true
            },

            name: {
                type: DataTypes.STRING(100),
                allowNull: false
            },

            code: {
                type: DataTypes.STRING(50),
                allowNull: false,
                unique: true
            },

            display_order: {
                type: DataTypes.INTEGER.UNSIGNED,
                allowNull: false,
                defaultValue: 0
            },

            status: {
                type: DataTypes.TINYINT.UNSIGNED,
                allowNull: false,
                defaultValue: 1
            },

            created_at: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW
            },

            updated_at: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW
            }
        },
        {
            tableName: 'lead_statuses',

            timestamps: true,

            createdAt: 'created_at',
            updatedAt: 'updated_at',

            indexes: [
                {
                    unique: true,
                    fields: ['code']
                },
                {
                    fields: [
                        'status',
                        'display_order'
                    ]
                }
            ]
        }
    );
}