import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('FeedbackCategory', {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            primaryKey: true,
            autoIncrement: true
        },
        category_name: {
            type: DataTypes.STRING(100),
            allowNull: false,
            unique: true
        },
        order_by: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            defaultValue: 0
        }
    }, {
        tableName: 'feedback_category',
        timestamps: false
    });
};