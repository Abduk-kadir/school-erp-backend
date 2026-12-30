import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('CommunicationDetails', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    communication_id: { type: DataTypes.INTEGER },
    student_id: { type: DataTypes.INTEGER },
    regi_id: { type: DataTypes.STRING },
    role_id: { type: DataTypes.INTEGER },
    added_date: { type: DataTypes.DATE }    
  }, {
    tableName: 'tbl_communication_details',
    timestamps: false
  });
};