import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('StudentEnquiryDetails', {
    enquiry_id:{ type: DataTypes.INTEGER },
    status: { type: DataTypes.TEXT },
    visit_date: { type: DataTypes.DATEONLY },
    added_by:{ type: DataTypes.INTEGER },
    status_date:{ type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    created:{ type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    modified:{ type: DataTypes.DATE, defaultValue: DataTypes.NOW }
  }, {
    tableName: 'tbl_student_enquiries_details',
    timestamps: false
  });
};
