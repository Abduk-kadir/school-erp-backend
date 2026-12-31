'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class caste_master extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      caste_master.hasMany(models.PersonalInformation, {
        foreignKey: 'cast',
        as: 'personalInformations',
      });
    }
  }
  caste_master.init({
    value: DataTypes.STRING
  }, {
    sequelize,
    modelName: 'caste_master',
  });
  return caste_master;
};