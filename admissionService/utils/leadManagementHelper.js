const { Op, QueryTypes, literal } = require('sequelize');
const getTokenFromHeader = require('./getTokenFromHeader');
const verifyToken = require('./verifyToken');
const { StaffRegistration, class_master, sequelize } = require('../models');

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

const STAFF_NAME_ATTRIBUTES = ['id', ['firstname', 'first_name'], ['surname', 'last_name']];

// Mirrors the reference Users fields; the password column is never selected.
const STAFF_FULL_ATTRIBUTES = [
  'id',
  ['firstname', 'first_name'],
  ['surname', 'last_name'],
  'email',
  ['mobile_number', 'phone'],
  ['staff_photo', 'photo'],
  ['role_id', 'role'],
  [literal('NULL'), 'last_login'],
];

const CLASS_ATTRIBUTES = ['id', ['class_name', 'class']];

const LEAD_DUPLICATE_ATTRIBUTES = ['id', 'lead_no', 'student_name', 'parent_name', 'mobile'];

const LEAD_SUMMARY_ATTRIBUTES = [
  'id',
  'lead_no',
  'student_name',
  'parent_name',
  'mobile',
  'alternate_mobile',
  'whatsapp',
  'email',
];

const FOLLOWUP_TYPES = ['Call', 'WhatsApp', 'Email', 'Visit'];
const FOLLOWUP_STATUSES = ['Pending', 'Completed', 'Cancelled'];

function counselorInclude(attributes = STAFF_FULL_ATTRIBUTES) {
  return {
    model: StaffRegistration,
    as: 'counselor',
    attributes,
    required: false,
  };
}

function classInclude() {
  return {
    model: class_master,
    as: 'applyingClass',
    attributes: CLASS_ATTRIBUTES,
    required: false,
  };
}

function generateLeadNo() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const time = String(Date.now()).slice(-6);

  return `LD-${year}${month}${day}-${time}`;
}

function formatDateTime(value) {
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getPagination(page, limit, defaultLimit, maxLimit) {
  const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
  const limitNumber = Math.min(Math.max(parseInt(limit, 10) || defaultLimit, 1), maxLimit);

  return {
    pageNumber,
    limitNumber,
    offset: (pageNumber - 1) * limitNumber,
  };
}

function buildLeadSearch(searchText, fields = ['lead_no', 'student_name', 'parent_name', 'mobile']) {
  return fields.map((field) => ({ [field]: { [Op.like]: `%${searchText}%` } }));
}

// Leads whose latest follow-up has a next_followup_at inside the given date range.
async function findLeadIdsByNextFollowup(from, to) {
  const conditions = [];
  const replacements = {};

  if (from) {
    conditions.push('lf.next_followup_at >= :from');
    replacements.from = `${from} 00:00:00`;
  }

  if (to) {
    conditions.push('lf.next_followup_at <= :to');
    replacements.to = `${to} 23:59:59`;
  }

  const rows = await sequelize.query(
    `SELECT lf.lead_id
     FROM lead_followups lf
     WHERE lf.id = (
       SELECT lf2.id
       FROM lead_followups lf2
       WHERE lf2.lead_id = lf.lead_id
       ORDER BY lf2.followup_at DESC, lf2.id DESC
       LIMIT 1
     )
     AND lf.next_followup_at IS NOT NULL
     AND ${conditions.join(' AND ')}`,
    { replacements, type: QueryTypes.SELECT }
  );

  return rows.map((row) => row.lead_id);
}

module.exports = {
  getStaffId,
  STAFF_NAME_ATTRIBUTES,
  STAFF_FULL_ATTRIBUTES,
  CLASS_ATTRIBUTES,
  LEAD_DUPLICATE_ATTRIBUTES,
  LEAD_SUMMARY_ATTRIBUTES,
  FOLLOWUP_TYPES,
  FOLLOWUP_STATUSES,
  counselorInclude,
  classInclude,
  generateLeadNo,
  formatDateTime,
  getPagination,
  buildLeadSearch,
  findLeadIdsByNextFollowup,
};
