import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('FeedbackForms', {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            primaryKey: true,
            autoIncrement: true
        },
        feedback_name: {
            type: DataTypes.STRING(200),
            allowNull: false
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        feedback_type: {
            type: DataTypes.ENUM(
                'Teacher',
                'Student',
                'Parent'
            ),
            allowNull: false
        },
        start_at: {
            type: DataTypes.DATE,
            allowNull: true
        },
        end_at: {
            type: DataTypes.DATE,
            allowNull: true
        },
        status: {
            type: DataTypes.ENUM(
                'draft',
                'published',
                'closed',
                'archived'
            ),
            allowNull: false,
            defaultValue: 'draft'
        },
        number_of_que_per_page: {
            type: DataTypes.SMALLINT.UNSIGNED,
            allowNull: false,
            defaultValue: 5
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
        tableName: 'feedback_forms',
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at'
    });
};