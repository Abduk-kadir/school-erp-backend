import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('FeedbackQueAssignmentSettings', {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            primaryKey: true,
            autoIncrement: true
        },
        form_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false
        },
        question_ids: {
            type: DataTypes.TEXT,
            allowNull: false,
            comment: 'Comma-separated feedback question IDs'
        },
        class_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: true
        },
        teacher_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: true
        },
        subject_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: true
        },
        division_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: true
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
    }, {
        tableName: 'feedback_que_assignment_settings',
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at'
    });
};