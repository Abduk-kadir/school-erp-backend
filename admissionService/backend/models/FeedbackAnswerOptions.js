import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('FeedbackAnswerOptions', {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            primaryKey: true,
            autoIncrement: true
        },
        answer_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false
        },
        option_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false
        }
    }, {
        tableName: 'feedback_answer_options',
        timestamps: false
    });
};