const getTokenFromHeader = require('./getTokenFromHeader');
const verifyToken = require('./verifyToken');
const { StaffRegistration } = require('../models');

async function getStaffId(req) {
  if (req.staff) return Number(req.staff);

  let id = null;
  const token = getTokenFromHeader(req);
  if (token) {
    const decoded = verifyToken(token);
    if (decoded?.id) id = Number(decoded.id);
  }

  if (!id) {
    const fromBody = req.body?.added_by ?? req.body?.staffid ?? req.body?.staffId;
    if (fromBody != null && fromBody !== '') id = Number(fromBody);
  }

  if (!Number.isInteger(id) || id <= 0) return null;

  const staff = await StaffRegistration.findByPk(id, { attributes: ['id'] });
  return staff ? staff.id : null;
}

function isValidDateTime(value) {
  if (!value) return false;

  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

function isValidTodoId(id) {
  return Boolean(id) && /^\d+$/.test(id);
}

function validateTodo({ message, datetime }) {
  if (!message || typeof message !== 'string' || !message.trim()) {
    return 'Task message is required';
  }

  if (message.trim().length > 5000) {
    return 'Task message cannot exceed 5000 characters';
  }

  if (!isValidDateTime(datetime)) {
    return 'Valid date and time is required';
  }

  return null;
}

function getMonthRange(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  const nextMonth = new Date(Date.UTC(year, monthNumber, 1));

  return {
    startDate: `${month}-01 00:00:00`,
    endDate: `${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, '0')}-01 00:00:00`,
  };
}

module.exports = {
  getStaffId,
  isValidDateTime,
  isValidTodoId,
  validateTodo,
  getMonthRange,
};
