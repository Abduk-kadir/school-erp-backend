'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class visitor_visit extends Model {
    static associate(models) {
      visitor_visit.belongsTo(models.visitor, {
        foreignKey: 'visitor_id',
        as: 'visitor',
      });
      visitor_visit.belongsTo(models.StaffRegistration, {
        foreignKey: 'to_meet',
        as: 'toMeetStaff',
      });
      visitor_visit.belongsTo(models.StaffRegistration, {
        foreignKey: 'added_by',
        as: 'addedBy',
      });
    }
  }

  visitor_visit.init(
    {
      visitor_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      to_meet: DataTypes.INTEGER,
      meeting_purpose: DataTypes.TEXT,
      in_date_time: DataTypes.DATE,
      out_date_time: DataTypes.DATE,
      vehicle_number: DataTypes.STRING,
      remarks: DataTypes.TEXT,
      photo: DataTypes.STRING,
      gate_no: DataTypes.STRING,
      added_by: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: 'visitor_visit',
      tableName: 'visitor_visits',
      createdAt: 'created',
      updatedAt: 'modified',
    }
  );

  return visitor_visit;
};
