'use strict';

const { Model } = require('sequelize');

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

module.exports = (sequelize, DataTypes) => {
  class ticket extends Model {
    static associate(models) {
      ticket.belongsTo(models.par_student_personal_information, {
        foreignKey: 'regi_id',
        as: 'student',
      });
      models.par_student_personal_information.hasMany(ticket, {
        foreignKey: 'regi_id',
        as: 'tickets',
      });
      ticket.belongsTo(models.StaffRegistration, {
        foreignKey: 'staff_id',
        as: 'staff',
      });
      models.StaffRegistration.hasMany(ticket, {
        foreignKey: 'staff_id',
        as: 'staffTickets',
      });
      ticket.belongsTo(models.class_master, {
        foreignKey: 'class_id',
        as: 'class',
      });
      models.class_master.hasMany(ticket, {
        foreignKey: 'class_id',
        as: 'tickets',
      });
      ticket.belongsTo(models.division_master, {
        foreignKey: 'division_id',
        as: 'division',
      });
      models.division_master.hasMany(ticket, {
        foreignKey: 'division_id',
        as: 'tickets',
      });
      ticket.belongsTo(models.ticket_category, {
        foreignKey: 'category_id',
        as: 'category',
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      });
      // created_by is polymorphic: no DB constraint, and only valid when created_by_type is 'staff'.
      ticket.belongsTo(models.StaffRegistration, {
        foreignKey: 'created_by',
        as: 'createdUser',
        constraints: false,
      });
      ticket.hasMany(models.ticket_message, {
        foreignKey: 'ticket_id',
        as: 'messages',
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      });
    }
  }

  ticket.init(
    {
      ticket_no: {
        unique: 'uq_tickets_ticket_no',
        allowNull: false,
        type: DataTypes.STRING(30),
      },
      academic_year: {
        allowNull: false,
        type: DataTypes.SMALLINT.UNSIGNED,
      },
      regi_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      staff_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      created_by: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      created_by_type: {
        allowNull: false,
        type: DataTypes.ENUM('student', 'staff'),
      },
      assigned_to: {
        allowNull: true,
        type: DataTypes.TEXT,
      },
      class_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      division_id: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      category_id: {
        allowNull: false,
        type: DataTypes.INTEGER,
      },
      subject: {
        allowNull: false,
        type: DataTypes.STRING(255),
      },
      status: {
        allowNull: false,
        type: DataTypes.ENUM('Open', 'Closed'),
        defaultValue: 'Open',
      },
      closed_by: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      closed_at: {
        allowNull: true,
        type: DataTypes.DATE,
      },
      reopened_count: {
        allowNull: false,
        type: DataTypes.SMALLINT.UNSIGNED,
        defaultValue: 0,
      },
      last_reply_by: {
        allowNull: true,
        type: DataTypes.INTEGER,
      },
      last_reply_type: {
        allowNull: true,
        type: DataTypes.ENUM('student', 'staff'),
      },
      last_reply_date: {
        allowNull: true,
        type: DataTypes.DATE,
      },
    },
    {
      sequelize,
      modelName: 'ticket',
      tableName: 'tickets',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [
        {
          name: 'uq_tickets_ticket_no',
          unique: true,
          fields: ['ticket_no'],
        },
        ...INDEXES.map((fields) => ({
          name: `idx_tickets_${fields.join('_')}`,
          // MySQL requires a prefix length when indexing a TEXT column.
          fields: fields.map((field) => (field === 'assigned_to' ? { name: field, length: 191 } : field)),
        })),
      ],
    }
  );

  return ticket;
};
