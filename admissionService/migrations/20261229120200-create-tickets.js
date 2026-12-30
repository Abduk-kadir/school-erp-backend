'use strict';

const INDEXES = [
  ['regi_id'],
  ['regi_id', 'status'],
  ['regi_id', 'academic_year'],
  ['staff_id'],
  ['assigned_to'],
  ['assigned_to', 'status'],
  ['category_id'],
  ['category_id', 'status'],
  ['class_id'],
  ['class_id', 'division_id'],
  ['academic_year'],
  ['status'],
  ['created_by'],
  ['created_by_type'],
  ['closed_by'],
  ['closed_at'],
  ['last_reply_by'],
  ['last_reply_date'],
  ['created_at'],
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const reference = (model, allowNull, onDelete) => ({
      allowNull,
      type: Sequelize.INTEGER,
      references: { model, key: 'id' },
      onUpdate: 'CASCADE',
      onDelete,
    });

    // created_by, closed_by and last_reply_by hold either a staff id or a student id,
    // so they are intentionally left without foreign keys.
    await queryInterface.createTable('tickets', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      ticket_no: {
        allowNull: false,
        type: Sequelize.STRING(30),
      },
      // Session year (DB_YEAR); there is no academic year model in this app.
      academic_year: {
        allowNull: false,
        type: Sequelize.SMALLINT.UNSIGNED,
      },
      regi_id: reference('par_student_personal_informations', true, 'SET NULL'),
      staff_id: reference('StaffRegistrations', true, 'SET NULL'),
      created_by: {
        allowNull: false,
        type: Sequelize.INTEGER,
      },
      created_by_type: {
        allowNull: false,
        type: Sequelize.ENUM('student', 'staff'),
      },
      assigned_to: {
        allowNull: true,
        type: Sequelize.TEXT,
      },
      class_id: reference('class_masters', true, 'SET NULL'),
      division_id: reference('division_masters', true, 'SET NULL'),
      category_id: reference('ticket_categories', false, 'RESTRICT'),
      subject: {
        allowNull: false,
        type: Sequelize.STRING(255),
      },
      status: {
        allowNull: false,
        type: Sequelize.ENUM('Open', 'Closed'),
        defaultValue: 'Open',
      },
      closed_by: {
        allowNull: true,
        type: Sequelize.INTEGER,
      },
      closed_at: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      reopened_count: {
        allowNull: false,
        type: Sequelize.SMALLINT.UNSIGNED,
        defaultValue: 0,
      },
      last_reply_by: {
        allowNull: true,
        type: Sequelize.INTEGER,
      },
      last_reply_type: {
        allowNull: true,
        type: Sequelize.ENUM('student', 'staff'),
      },
      last_reply_date: {
        allowNull: true,
        type: Sequelize.DATE,
      },
      created_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
      updated_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
      },
    });

    await queryInterface.addIndex('tickets', ['ticket_no'], {
      name: 'uq_tickets_ticket_no',
      unique: true,
    });

    for (const fields of INDEXES) {
      await queryInterface.addIndex(
        'tickets',
        // MySQL requires a prefix length when indexing a TEXT column.
        fields.map((field) => (field === 'assigned_to' ? { name: field, length: 191 } : field)),
        { name: `idx_tickets_${fields.join('_')}` }
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('tickets');
  },
};
