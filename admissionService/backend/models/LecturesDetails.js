import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('LecturesDetails', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    lecture_id: DataTypes.INTEGER,
    topic_id: DataTypes.INTEGER,
    lecture_date: { type: DataTypes.DATE, allowNull: false },
    number_of_lecture: DataTypes.INTEGER,
    remarks: DataTypes.STRING
  }, {
    tableName: 'tbl_lecture_details',
    timestamps: false
  });
};
