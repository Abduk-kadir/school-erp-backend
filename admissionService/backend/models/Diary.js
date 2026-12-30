import { DataTypes } from 'sequelize';
export default (sequelize) => {
  return sequelize.define('Diary', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    class: { type: DataTypes.INTEGER },
    division: { type: DataTypes.STRING },
    subject_id: { type: DataTypes.INTEGER },
    added_by: { type: DataTypes.INTEGER },
    added_date: { type: DataTypes.DATE }
  }, {
    tableName: 'tbl_diary',
    timestamps: false
  });
};