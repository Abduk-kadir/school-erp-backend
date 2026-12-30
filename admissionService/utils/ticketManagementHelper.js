const fs = require('fs');
const path = require('path');
const { Op, literal } = require('sequelize');
const getTokenFromHeader = require('./getTokenFromHeader');
const verifyToken = require('./verifyToken');
const { TICKET_UPLOAD_ROOT } = require('../middlewares/multerConfig');
const {
  StaffRegistration,
  Role,
  class_master,
  division_master,
  par_student_personal_information: Student,
  ticket: Ticket,
  ticket_category: TicketCategory,
} = require('../models');

const ADMIN_ROLE_NAMES = ['admin', 'administrator'];

function isAdminRole(role) {
  if (!role || !role.is_active) return false;
  if (role.is_super_admin) return true;
  return ADMIN_ROLE_NAMES.includes(String(role.role_name || '').trim().toLowerCase());
}

// Identity comes only from a verified staff JWT, because it decides admin visibility.
async function getLoggedInStaff(req) {
  let id = req.staff ? Number(req.staff) : null;

  if (!id) {
    const token = getTokenFromHeader(req);
    const decoded = token ? verifyToken(token) : null;
    if (decoded?.id && decoded.scope === 'staff') id = Number(decoded.id);
  }

  if (!Number.isInteger(id) || id <= 0) return null;

  const staff = await StaffRegistration.findByPk(id, {
    attributes: ['id', 'role_id'],
    include: [
      {
        model: Role,
        as: 'roleInfo',
        attributes: ['id', 'role_name', 'is_super_admin', 'is_active'],
        required: false,
      },
    ],
  });

  if (!staff) return null;

  return { id: staff.id, isAdmin: isAdminRole(staff.roleInfo) };
}

async function requireTicketStaff(req, res, next) {
  try {
    const staff = await getLoggedInStaff(req);
    if (!staff) {
      return res.status(401).json({
        success: false,
        message: 'Session expired or user not logged in.',
      });
    }
    req.ticketStaff = staff;
    return next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

// Student tokens carry the permanent-student primary key in reg_no.
async function getLoggedInStudent(req) {
  const token = getTokenFromHeader(req);
  const decoded = token ? verifyToken(token) : null;
  if (!decoded || decoded.scope === 'staff') return null;

  const id = Number(decoded.reg_no);
  if (!Number.isInteger(id) || id <= 0) return null;

  const student = await Student.findByPk(id, {
    attributes: ['id', 'class', 'division'],
  });
  if (!student) return null;

  return {
    id: student.id,
    class_id: student.class || null,
    division_id: student.division || null,
  };
}

async function requireTicketStudent(req, res, next) {
  try {
    const student = await getLoggedInStudent(req);
    if (!student) {
      return res.status(401).json({
        success: false,
        message: 'Session expired or user not logged in.',
      });
    }
    req.ticketStudent = student;
    return next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

const STAFF_FIRST_NAME_ATTRIBUTES = ['id', ['firstname', 'first_name']];
const STAFF_NAME_ATTRIBUTES = [...STAFF_FIRST_NAME_ATTRIBUTES, ['surname', 'last_name']];
const STAFF_CONTACT_ATTRIBUTES = [...STAFF_NAME_ATTRIBUTES, 'email'];

const CLASS_ATTRIBUTES = ['id', ['class_name', 'class']];
const DIVISION_ATTRIBUTES = ['id', ['division_name', 'division']];

// regi_id stores the student's primary key (the same id carried by student tokens).
const STUDENT_NAME_ATTRIBUTES = [
  ['id', 'regi_id'],
  ['first_name', 'student_first_name'],
  ['last_name', 'student_last_name'],
];

const STUDENT_SENDER_ATTRIBUTES = [
  'id',
  ['id', 'regi_id'],
  ['first_name', 'student_first_name'],
  ['last_name', 'student_last_name'],
  ['photo_url', 'photo'],
];

// Mirrors the reference Student fields; the password column is never selected.
const STUDENT_FULL_ATTRIBUTES = [
  'id',
  ['first_name', 'student_first_name'],
  ['father_name', 'student_father_name'],
  ['last_name', 'student_last_name'],
  ['rollnumber', 'roll_no'],
  ['photo_url', 'photo'],
  ['id', 'regi_id'],
  ['class', 'course_applied'],
  'division',
  'address',
  ['contact_number', 'mobile_no'],
  ['blood_groop', 'blood_group'],
  ['dob', 'date_of_birth'],
  'rfid',
  'email',
  [literal('NULL'), 'registration_flag'],
  [literal('NULL'), 'form_steps_flag'],
];

function staffInclude(as, attributes = STAFF_NAME_ATTRIBUTES) {
  return { model: StaffRegistration, as, attributes, required: false };
}

function classInclude() {
  return { model: class_master, as: 'class', attributes: CLASS_ATTRIBUTES, required: false };
}

function divisionInclude() {
  return { model: division_master, as: 'division', attributes: DIVISION_ATTRIBUTES, required: false };
}

function studentInclude(attributes = STUDENT_NAME_ATTRIBUTES) {
  return { model: Student, as: 'student', attributes, required: false };
}

function categoryInclude(attributes = ['id', 'name']) {
  const include = { model: TicketCategory, as: 'category', required: false };
  if (attributes) include.attributes = attributes;
  return include;
}

function getDataTableParams(query = {}) {
  return {
    draw: parseInt(query.draw || 1),
    start: parseInt(query.start || 0),
    length: parseInt(query.length || 10),
  };
}

function getAcademicYear() {
  const year = Number(process.env.DB_YEAR);
  return /^\d{4}$/.test(String(year)) ? year : new Date().getFullYear();
}

async function generateTicketNo(year, transaction) {
  const lastTicket = await Ticket.findOne({
    where: { ticket_no: { [Op.like]: `TKT${year}-%` } },
    attributes: ['ticket_no'],
    order: [['ticket_no', 'DESC']],
    transaction,
  });

  const nextNumber = lastTicket ? parseInt(lastTicket.ticket_no.split('-')[1], 10) + 1 : 1;
  return `TKT${year}-${String(nextNumber).padStart(6, '0')}`;
}

function assignedToCondition(userId) {
  return {
    [Op.or]: [
      userId,
      { [Op.like]: `${userId},%` },
      { [Op.like]: `%,${userId}` },
      { [Op.like]: `%,${userId},%` },
    ],
  };
}

function buildVisibilityWhere(staff) {
  if (staff.isAdmin) return {};

  return {
    [Op.and]: [
      {
        [Op.or]: [
          { created_by: staff.id, created_by_type: 'staff' },
          { staff_id: staff.id },
          { assigned_to: assignedToCondition(staff.id) },
        ],
      },
    ],
  };
}

function parseAssignedIds(assignedTo) {
  return (assignedTo || '').split(',').filter(Boolean);
}

function joinName(first, last) {
  return [first, last].filter(Boolean).join(' ');
}

function buildFileColumns(files = [], fillEmpty = false) {
  const columns = {};

  for (let no = 1; no <= 3; no += 1) {
    const file = files[no - 1];
    if (!file && !fillEmpty) continue;

    columns[`file${no}`] = file ? file.filename : null;
    columns[`file${no}_original_name`] = file ? String(file.originalname).slice(0, 255) : null;
    columns[`file${no}_type`] = file ? file.mimetype : null;
  }

  return columns;
}

function removeUploadedFiles(files = []) {
  for (const file of files || []) {
    fs.unlink(file.path, () => {});
  }
}

function getAttachmentPath(fileName) {
  return path.join(TICKET_UPLOAD_ROOT, path.basename(fileName));
}

function buildAttachments(msg, basePath = '/api/admin/ticket') {
  const attachments = [];

  for (let no = 1; no <= 3; no += 1) {
    if (!msg[`file${no}`]) continue;

    attachments.push({
      file_name: msg[`file${no}`],
      original_name: msg[`file${no}_original_name`],
      mime_type: msg[`file${no}_type`],
      view_url: `${basePath}/view-file/${msg.id}/${no}`,
      download_url: `${basePath}/download/${msg.id}/${no}`,
    });
  }

  return attachments;
}

async function rollbackQuietly(transaction) {
  if (transaction && !transaction.finished) await transaction.rollback();
}

module.exports = {
  getLoggedInStaff,
  requireTicketStaff,
  getLoggedInStudent,
  requireTicketStudent,
  isAdminRole,
  STAFF_FIRST_NAME_ATTRIBUTES,
  STAFF_NAME_ATTRIBUTES,
  STAFF_CONTACT_ATTRIBUTES,
  CLASS_ATTRIBUTES,
  DIVISION_ATTRIBUTES,
  STUDENT_NAME_ATTRIBUTES,
  STUDENT_SENDER_ATTRIBUTES,
  STUDENT_FULL_ATTRIBUTES,
  staffInclude,
  classInclude,
  divisionInclude,
  studentInclude,
  categoryInclude,
  getDataTableParams,
  getAcademicYear,
  generateTicketNo,
  assignedToCondition,
  buildVisibilityWhere,
  parseAssignedIds,
  joinName,
  buildFileColumns,
  removeUploadedFiles,
  getAttachmentPath,
  buildAttachments,
  rollbackQuietly,
};
