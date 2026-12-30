import { DataTypes } from 'sequelize';

export default (sequelize) => {
    return sequelize.define('VisitorVisit', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        visitor_id: {
            type: DataTypes.INTEGER,
            allowNull: false
        },
        to_meet: DataTypes.STRING,
        meeting_purpose: DataTypes.TEXT,
        in_date_time: DataTypes.DATE,
        out_date_time: DataTypes.DATE,
        vehicle_number: DataTypes.STRING,
        remarks: DataTypes.TEXT,
        photo: DataTypes.STRING,
        gate_no: DataTypes.STRING,
        added_by: DataTypes.INTEGER,
        created: DataTypes.DATE,
        modified: DataTypes.DATE
    }, {
        tableName: 'visitor_visits',
        timestamps: false
    });
};