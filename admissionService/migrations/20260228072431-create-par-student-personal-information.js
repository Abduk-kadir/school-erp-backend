'use strict';
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('par_student_personal_informations', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER
      },
      reg_no: {
        type: Sequelize.BIGINT
      },
      first_name: {
        type: Sequelize.STRING
      },
      last_name: {
        type: Sequelize.STRING
      },
      father_name: {
        type: Sequelize.STRING
      },
      mother_name: {
        type: Sequelize.STRING
      },
      class: {
        type: Sequelize.INTEGER
      },
      feegroupid:{
        type: Sequelize.INTEGER

      },
      division: {
        type: Sequelize.INTEGER
      },
      contact_number: {
        type: Sequelize.STRING
      },
      contact_number_second: {
        type: Sequelize.STRING
      },
      rfid: {
        type: Sequelize.STRING
      },
      cast:{
        type:Sequelize.INTEGER
      },
      email:{
        type:Sequelize.STRING
      },
      password: {
        type: Sequelize.STRING
      },
      dob: {
        type: Sequelize.STRING
      },
      blood_groop: {
        type: Sequelize.STRING
      },
      student_type:{
        type:Sequelize.INTEGER
      },
      gender:{
        type:Sequelize.INTEGER
      },
      grno:{
        type:Sequelize.BIGINT,
        allowNull:true
      },
      photo_url:{
        type: Sequelize.STRING

      },
      religion: {
        type: Sequelize.STRING
      },
      nationality: {
        type: Sequelize.STRING
      },
      pen_number: {
        type: Sequelize.STRING
      },
      placeofbirth: {
        type: Sequelize.STRING
      },
      name: {
        type: Sequelize.STRING
      },
      subcaste: {
        type: Sequelize.STRING
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE
      }
    });
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('par_student_personal_informations');
  }
};