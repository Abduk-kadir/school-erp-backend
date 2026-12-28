const getTokenFromHeader = require('../../utils/getTokenFromHeader');
const verifyToken = require('../../utils/verifyToken');

function getStaffId(req) {
  if (req.staff) return Number(req.staff);

  const token = getTokenFromHeader(req);
  if (token) {
    const decoded = verifyToken(token);
    if (decoded?.id) return Number(decoded.id);
  }

  const fromBody = req.body?.added_by ?? req.body?.teacher_id ?? req.body?.staffid ?? req.body?.staffId;
  if (fromBody != null && fromBody !== '') return Number(fromBody);

  return null;
}

module.exports = {
  getStaffId,
};
