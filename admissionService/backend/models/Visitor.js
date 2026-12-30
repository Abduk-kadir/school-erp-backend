import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('Visitor', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        fullname: DataTypes.STRING,
        company_name: DataTypes.STRING,
        mobile_no: DataTypes.STRING,
        email_id: DataTypes.STRING,
        address: DataTypes.TEXT,
        added_by: DataTypes.INTEGER,
        otp: DataTypes.STRING,
        photo: DataTypes.STRING,
        verification_flag: {
            type: DataTypes.TINYINT,
            defaultValue: 0
        },
        created: DataTypes.DATE,
        modified: DataTypes.DATE
    }, {
        tableName: 'visitors',
        timestamps: false
    });
};