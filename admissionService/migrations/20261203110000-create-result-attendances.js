'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('result_attendances', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      exam_scheme_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'exam_schemes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      reg_no: {
        type: Sequelize.BIGINT,
        allowNull: false,
      },
      month_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'months', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      present_day: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      working_day: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
    });

    await queryInterface.addIndex('result_attendances', {
      fields: ['exam_scheme_id', 'reg_no', 'month_id'],
      unique: true,
      name: 'uk_result_attendances_scheme_reg_month',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('result_attendances');
  },
};
