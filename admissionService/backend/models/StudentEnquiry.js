import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('StudentEnquiry', {
    student_name: { type: DataTypes.STRING, allowNull: false },
    surname: { type: DataTypes.STRING, allowNull: false },
    admission_class: { type: DataTypes.INTEGER, allowNull: false },
    father_name: { type: DataTypes.STRING },
    father_contact: { type: DataTypes.STRING(15) },
    father_whatsapp: { type: DataTypes.STRING(15) },
    father_occupation: { type: DataTypes.STRING },
    father_income: { type: DataTypes.DECIMAL(10,2) },
    mother_name: { type: DataTypes.STRING },
    mother_contact: { type: DataTypes.STRING(15) },
    mother_whatsapp: { type: DataTypes.STRING(15) },
    mother_occupation: { type: DataTypes.STRING },
    mother_income: { type: DataTypes.DECIMAL(10,2) },
    address: { type: DataTypes.TEXT },
    sibling_studying: { type: DataTypes.ENUM("Yes","No") },
    sibling_details: { type: DataTypes.TEXT },
    visit_date: { type: DataTypes.DATEONLY },
    enquiry_by: { type: DataTypes.ENUM("visit","call","facebook","instagram") },
    status_update: { type: DataTypes.TEXT },
    pincode: { type: DataTypes.INTEGER },
    next_update_date: { type: DataTypes.DATEONLY },
    added_by:{ type: DataTypes.INTEGER },
    created_at:{ type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updated_at:{ type: DataTypes.DATE, defaultValue: DataTypes.NOW }
  }, {
    tableName: 'tbl_student_enquiries',
    timestamps: false
  });
};
