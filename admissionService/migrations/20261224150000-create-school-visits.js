'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('school_visits', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      first_name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      last_name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      // class master id
      std: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'class_masters', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      father_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      father_contact: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },
      mother_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      mother_contact: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },
      visit_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      message: {
        type: Sequelize.STRING(500),
        allowNull: true,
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

    await queryInterface.addIndex('school_visits', ['std'], {
      name: 'idx_school_visits_std',
    });
    await queryInterface.addIndex('school_visits', ['visit_date'], {
      name: 'idx_school_visits_visit_date',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('school_visits');
  },
};
