import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('FeedbackOptions', {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            primaryKey: true,
            autoIncrement: true
        },
        que_id: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false
        },
        opt_label: {
            type: DataTypes.STRING(20),
            allowNull: true
        },
        opt_text: {
            type: DataTypes.STRING(500),
            allowNull: false
        },
        option_order: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            defaultValue: 0
        },
        is_active: {
            type: DataTypes.TINYINT,
            allowNull: false,
            defaultValue: 1
        }
    }, {
        tableName: 'feedback_options',
        timestamps: false
    });
};