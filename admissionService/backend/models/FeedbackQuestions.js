import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('FeedbackQuestions', {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            primaryKey: true,
            autoIncrement: true
        },
        question_text: {
            type: DataTypes.TEXT,
            allowNull: false
        },
        question_type: {
            type: DataTypes.ENUM(
                'single_choice',
                'multiple_choice',
                'text'
            ),
            allowNull: false
        },
        is_compulsory: {
            type: DataTypes.TINYINT,
            allowNull: false,
            defaultValue: 1
        },
        order_by: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            defaultValue: 0
        },
        category_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: true
        },
        min_selections: {
            type: DataTypes.SMALLINT.UNSIGNED,
            allowNull: true
        },
        max_selections: {
            type: DataTypes.SMALLINT.UNSIGNED,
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
        tableName: 'feedback_questions',
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at'
    });
};