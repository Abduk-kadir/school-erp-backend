const { Op } = require('sequelize');
const {
  par_student_subject,
  ProgramSubject,
  classWiseSchool,
  institute,
  feedback_que_assignment_setting: Assignment,
} = require('../models');

const TIME_ZONE = 'Asia/Kolkata';

// Teacher feedback is scoped by teacher_id until project-wide login is added.
async function getTeacherId(req) {
  const raw = req.query?.teacher_id ?? req.body?.teacher_id;
  const fromRequest = Number(raw);
  if (Number.isInteger(fromRequest) && fromRequest > 0) return fromRequest;

  const assignmentId = Number(req.params?.assignmentId);
  if (!Number.isInteger(assignmentId) || assignmentId <= 0) return null;

  const assignment = await Assignment.findByPk(assignmentId, { attributes: ['teacher_id'] });
  const teacherId = Number(assignment?.teacher_id);
  return Number.isInteger(teacherId) && teacherId > 0 ? teacherId : null;
}

function handleError(res, error, message) {
  console.error(`${message}:`, error);

  if (error.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      success: false,
      message: 'A record with these details already exists.',
    });
  }

  if (error.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(409).json({
      success: false,
      message: 'This record is referenced by another record.',
    });
  }

  if (error.name === 'SequelizeValidationError') {
    return res.status(400).json({
      success: false,
      message: error.errors?.[0]?.message || 'Invalid data provided.',
    });
  }

  return res.status(error.statusCode || error.status || 500).json({
    success: false,
    message: error.statusCode || error.status ? error.message : message,
  });
}

function validateId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function getPagination(query = {}) {
  return {
    page: Math.max(1, parseInt(query.page, 10) || 1),
    size: Math.min(500, Math.max(1, parseInt(query.size, 10) || 10)),
  };
}

function parseFilters(queryFilters, { invalidAsEmpty = false } = {}) {
  try {
    const filters =
      typeof queryFilters === 'string' ? JSON.parse(queryFilters || '{}') : queryFilters || {};

    if (!filters || typeof filters !== 'object' || Array.isArray(filters)) {
      if (invalidAsEmpty) return {};
      return { error: 'Invalid filters format.' };
    }

    return { filters };
  } catch {
    if (invalidAsEmpty) return { filters: {} };
    return { error: 'Invalid filters format.' };
  }
}

function staffFullName(staff) {
  if (!staff) return '';
  return [staff.firstname, staff.father_name, staff.surname]
    .filter((value) => value != null && String(value).trim() !== '')
    .map((value) => String(value).trim())
    .join(' ');
}

function parseQuestionIds(value) {
  const values = Array.isArray(value) ? value : String(value ?? '').split(',');
  return [
    ...new Set(
      values
        .map((item) => String(item).trim())
        .filter(Boolean)
    ),
  ];
}

function parseNumericQuestionIds(value) {
  return parseQuestionIds(value)
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0);
}

function normalizeFeedbackType(form) {
  const value = String(form?.feedback_type || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (value.includes('parent')) return 'parent';
  if (value.includes('teacher')) return 'teacher';
  if (value.includes('student')) return 'student';
  return value;
}

function getISTDateTime() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
}

function parseFeedbackDateTime(value) {
  if (value === null || value === undefined || value === '') return NaN;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;

  const input = String(value).trim();
  if (!input) return NaN;
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(input)) return Date.parse(input);
  return Date.parse(`${input.replace(' ', 'T')}+05:30`);
}

function toDate(value) {
  const timestamp = parseFeedbackDateTime(value);
  return Number.isFinite(timestamp) ? new Date(timestamp) : null;
}

function formatDatabaseDateTime(value) {
  if (!value) return null;

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(value)) {
    return value.replace('T', ' ').slice(0, 19);
  }

  const date = toDate(value);
  if (!date) return null;

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
}

function badRequest(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function sendTeacherError(res, error) {
  console.error('Teacher feedback API:', error);

  return res.status(error.status || 500).json({
    success: false,
    message: error.status && error.status < 500 ? error.message : 'Unable to process feedback request.',
    ...(process.env.NODE_ENV !== 'production' && { detail: error.message }),
  });
}

async function getStudentSubjectIds(student, classId) {
  const subjectIds = new Set();

  if (student?.reg_no) {
    const rows = await par_student_subject.findAll({
      where: {
        student_reg_no: student.reg_no,
        ...(classId ? { class_id: classId } : {}),
      },
      attributes: ['subject_id'],
      raw: true,
    });
    rows.forEach((row) => {
      if (row.subject_id) subjectIds.add(String(row.subject_id));
    });
  }

  if (classId) {
    const compulsory = await ProgramSubject.findAll({
      where: { classId, isCompulsory: true },
      attributes: ['subjectId'],
      raw: true,
    });
    compulsory.forEach((row) => {
      if (row.subjectId) subjectIds.add(String(row.subjectId));
    });
  }

  return subjectIds;
}

async function getSchoolDetails() {
  const classSchool = await classWiseSchool.findOne({
    attributes: ['school_name', 'address'],
    order: [['id', 'ASC']],
    raw: true,
  });
  if (classSchool) return classSchool;

  const school = await institute.findOne({
    attributes: ['name', 'logo'],
    raw: true,
  });
  return school || null;
}

function getAcademicYearName() {
  const year = Number(process.env.DB_YEAR);
  return /^\d{4}$/.test(String(year)) ? String(year) : String(new Date().getFullYear());
}

module.exports = {
  TIME_ZONE,
  Op,
  getTeacherId,
  handleError,
  validateId,
  getPagination,
  parseFilters,
  staffFullName,
  parseQuestionIds,
  parseNumericQuestionIds,
  normalizeFeedbackType,
  getISTDateTime,
  parseFeedbackDateTime,
  toDate,
  formatDatabaseDateTime,
  badRequest,
  sendTeacherError,
  getStudentSubjectIds,
  getSchoolDetails,
  getAcademicYearName,
};
