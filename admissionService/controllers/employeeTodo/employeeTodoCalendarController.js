const { Op } = require('sequelize');
const { employee_todo: EmployeeToDo } = require('../../models');
const { getStaffId, getMonthRange } = require('../../utils/employeeTodoHelper');

const employeeTodoCalendarController = {
  getEmployeeTodoCalendar: async (req, res) => {
    try {
      const employeeId = await getStaffId(req);

      if (!employeeId) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized. Please login again.',
        });
      }

      const { month } = req.query;

      if (!month || typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        return res.status(400).json({
          success: false,
          message: 'Valid month is required. Format: YYYY-MM',
        });
      }

      const { startDate, endDate } = getMonthRange(month);

      if (!EmployeeToDo) {
        throw new Error('EmployeeToDo model not found.');
      }

      const tasks = await EmployeeToDo.findAll({
        attributes: ['id', 'message', 'datetime', 'created'],
        where: {
          added_by: employeeId,
          datetime: {
            [Op.gte]: startDate,
            [Op.lt]: endDate,
          },
        },
        order: [['datetime', 'ASC']],
        raw: true,
      });

      return res.status(200).json({
        success: true,
        message: 'Calendar tasks fetched successfully.',
        data: {
          month,
          tasks,
          total: tasks.length,
        },
      });
    } catch (error) {
      console.error('getEmployeeTodoCalendar:', error);

      return res.status(500).json({
        success: false,
        message: 'Failed to fetch calendar tasks.',
        error: error.message,
      });
    }
  },
};

module.exports = employeeTodoCalendarController;
