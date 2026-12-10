'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('exam_configures', 'formative_ratio', {
      type: Sequelize.DECIMAL(8, 2),
      allowNull: true,
    });
    await queryInterface.changeColumn('exam_configures', 'summative_ratio', {
      type: Sequelize.DECIMAL(8, 2),
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('exam_configures', 'formative_ratio', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.changeColumn('exam_configures', 'summative_ratio', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
  },
};
