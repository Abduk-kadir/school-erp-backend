const { Op } = require('sequelize');
const { employee_todo: EmployeeToDo } = require('../../models');
const { getStaffId, isValidTodoId, validateTodo } = require('../../utils/employeeTodoHelper');

const employeeTodoController = {
  getEmployeeTodos: async (req, res) => {
    try {
      const staffId = await getStaffId(req);

      if (!staffId) {
        return res.status(401).json({
          success: false,
          message: 'Session expired. Please login again.',
        });
      }

      let { page = 1, limit = 10, search = '', from_date, to_date } = req.query;

      page = Math.max(1, parseInt(page, 10) || 1);
      limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

      const where = {
        added_by: staffId,
      };

      const searchText = String(search).trim();

      if (searchText) {
        where.message = {
          [Op.like]: `%${searchText}%`,
        };
      }

      if (from_date || to_date) {
        where.datetime = {};

        if (from_date) {
          const startDate = new Date(`${from_date}T00:00:00`);

          if (Number.isNaN(startDate.getTime())) {
            return res.status(400).json({
              success: false,
              message: 'Invalid from date',
            });
          }

          where.datetime[Op.gte] = startDate;
        }

        if (to_date) {
          const endDate = new Date(`${to_date}T00:00:00`);

          if (Number.isNaN(endDate.getTime())) {
            return res.status(400).json({
              success: false,
              message: 'Invalid to date',
            });
          }

          endDate.setDate(endDate.getDate() + 1);
          where.datetime[Op.lt] = endDate;
        }
      }

      const offset = (page - 1) * limit;

      const { count, rows } = await EmployeeToDo.findAndCountAll({
        where,
        attributes: ['id', 'message', 'datetime', 'added_by', 'created', 'modified'],
        order: [
          ['datetime', 'ASC'],
          ['id', 'DESC'],
        ],
        limit,
        offset,
      });

      return res.json({
        success: true,
        data: {
          rows,
          count,
          page,
          limit,
          totalPages: Math.ceil(count / limit) || 1,
        },
      });
    } catch (error) {
      console.error('Get Employee ToDo Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to fetch ToDo list',
      });
    }
  },

  getEmployeeTodoDashboard: async (req, res) => {
    try {
      const staffId = await getStaffId(req);

      if (!staffId) {
        return res.status(401).json({
          success: false,
          message: 'Session expired. Please login again.',
        });
      }

      const now = new Date();

      const [total, upcoming, overdue] = await Promise.all([
        EmployeeToDo.count({
          where: {
            added_by: staffId,
          },
        }),

        EmployeeToDo.count({
          where: {
            added_by: staffId,
            datetime: {
              [Op.gte]: now,
            },
          },
        }),

        EmployeeToDo.count({
          where: {
            added_by: staffId,
            datetime: {
              [Op.lt]: now,
            },
          },
        }),
      ]);

      return res.json({
        success: true,
        data: {
          total,
          upcoming,
          overdue,
        },
      });
    } catch (error) {
      console.error('Employee ToDo Dashboard Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to fetch dashboard',
      });
    }
  },

  createEmployeeTodo: async (req, res) => {
    try {
      const staffId = await getStaffId(req);

      if (!staffId) {
        return res.status(401).json({
          success: false,
          message: 'Session expired. Please login again.',
        });
      }

      const body = req.body || {};
      const validationError = validateTodo(body);

      if (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError,
        });
      }

      const todo = await EmployeeToDo.create({
        message: body.message.trim(),
        datetime: new Date(body.datetime),
        added_by: staffId,
      });

      return res.status(201).json({
        success: true,
        message: 'ToDo created successfully',
        data: todo,
      });
    } catch (error) {
      console.error('Create Employee ToDo Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to create ToDo',
      });
    }
  },

  updateEmployeeTodo: async (req, res) => {
    try {
      const staffId = await getStaffId(req);

      if (!staffId) {
        return res.status(401).json({
          success: false,
          message: 'Session expired. Please login again.',
        });
      }

      const { id } = req.params;
      const body = req.body || {};

      if (!isValidTodoId(id)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid ToDo ID',
        });
      }

      const validationError = validateTodo(body);

      if (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError,
        });
      }

      const todo = await EmployeeToDo.findOne({
        where: {
          id,
          added_by: staffId,
        },
      });

      if (!todo) {
        return res.status(404).json({
          success: false,
          message: 'ToDo not found',
        });
      }

      await todo.update({
        message: body.message.trim(),
        datetime: new Date(body.datetime),
        modified: new Date(),
      });

      return res.json({
        success: true,
        message: 'ToDo updated successfully',
        data: todo,
      });
    } catch (error) {
      console.error('Update Employee ToDo Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to update ToDo',
      });
    }
  },

  deleteEmployeeTodo: async (req, res) => {
    try {
      const staffId = await getStaffId(req);

      if (!staffId) {
        return res.status(401).json({
          success: false,
          message: 'Session expired. Please login again.',
        });
      }

      const { id } = req.params;

      if (!isValidTodoId(id)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid ToDo ID',
        });
      }

      const todo = await EmployeeToDo.findOne({
        where: {
          id,
          added_by: staffId,
        },
      });

      if (!todo) {
        return res.status(404).json({
          success: false,
          message: 'ToDo not found',
        });
      }

      await todo.destroy();

      return res.json({
        success: true,
        message: 'ToDo deleted successfully',
      });
    } catch (error) {
      console.error('Delete Employee ToDo Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to delete ToDo',
      });
    }
  },
};

module.exports = employeeTodoController;
