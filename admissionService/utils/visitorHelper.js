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

function getBaseUrl(req) {
  return process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
}

function getStaffName(staff) {
  if (!staff) return '';
  return [staff.firstname, staff.surname].filter(Boolean).join(' ');
}

module.exports = {
  getStaffId,
  getBaseUrl,
  getStaffName,
};
