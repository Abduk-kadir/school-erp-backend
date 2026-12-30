import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('FeedbackSubmissions', {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            primaryKey: true,
            autoIncrement: true
        },
        form_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false
        },
        setting_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false
        },
        student_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: true
        },
        teacher_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: true
        },
        submission_status: {
            type: DataTypes.ENUM('in_progress', 'submitted'),
            allowNull: false,
            defaultValue: 'in_progress'
        },
        started_at: {
            type: DataTypes.DATE,
            allowNull: true
        },
        submitted_at: {
            type: DataTypes.DATE,
            allowNull: true
        }
    }, {
        tableName: 'feedback_submissions',
        timestamps: false
    });
};