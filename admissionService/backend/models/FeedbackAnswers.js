import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('FeedbackAnswers', {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            primaryKey: true,
            autoIncrement: true
        },
        submission_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false
        },
        question_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false
        },
        answer_text: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        question_status: {
            type: DataTypes.ENUM('pending', 'marked'),
            allowNull: false,
            defaultValue: 'pending'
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
        tableName: 'feedback_answers',
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at'
    });
};