'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('in_out_attendances', 'staffid', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addColumn('in_out_attendances', 'ismarkedbymachine', {
      type: Sequelize.BOOLEAN,
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('in_out_attendances', 'ismarkedbymachine');
    await queryInterface.removeColumn('in_out_attendances', 'staffid');
  },
};
