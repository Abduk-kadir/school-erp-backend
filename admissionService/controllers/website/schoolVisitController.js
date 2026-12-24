const asyncHandler = require('express-async-handler');
const { Op } = require('sequelize');
const { school_visit, class_master } = require('../../models');
const { getDataTable } = require('../../helper');

const visitInclude = [
  { model: class_master, as: 'classInfo', attributes: ['id', 'class_name'] },
];

const httpError = (statusCode, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const toNumberOrNull = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const getQueryValue = (query, name) => query[`filter[${name}]`] ?? query[name] ?? '';

const readText = (value) => (value === undefined || value === null ? '' : String(value).trim());

// Accepts YYYY-MM-DD and checks the date really exists (rejects e.g. 2026-02-30)
const isValidDateOnly = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

function readVisit(body) {
  const message = readText(body.message);
  return {
    first_name: readText(body.first_name),
    last_name: readText(body.last_name),
    std: toNumberOrNull(body.std ?? body.class_id),
    father_name: readText(body.father_name),
    father_contact: readText(body.father_contact),
    mother_name: readText(body.mother_name),
    mother_contact: readText(body.mother_contact),
    visit_date: readText(body.visit_date),
    message: message || null,
  };
}

async function validate(visit) {
  const required = (value, label, max) => {
    if (!value) throw httpError(400, `${label} is required`);
    if (value.length > max) throw httpError(400, `${label} must be at most ${max} characters`);
  };
  required(visit.first_name, 'First name', 100);
  required(visit.last_name, 'Last name', 100);
  required(visit.father_name, 'Father name', 150);
  required(visit.mother_name, 'Mother name', 150);

  if (!/^\d{10}$/.test(visit.father_contact)) {
    throw httpError(400, 'Father contact must be a 10 digit number');
  }
  if (!/^\d{10}$/.test(visit.mother_contact)) {
    throw httpError(400, 'Mother contact must be a 10 digit number');
  }
  if (!visit.visit_date) throw httpError(400, 'Visit date is required');
  if (!isValidDateOnly(visit.visit_date)) {
    throw httpError(400, 'Visit date must be a valid date in YYYY-MM-DD format');
  }
  if (visit.message && visit.message.length > 500) {
    throw httpError(400, 'Message must be at most 500 characters');
  }

  if (!visit.std) throw httpError(400, 'Std (class) is required');
  if (!(await class_master.findByPk(visit.std))) {
    throw httpError(400, 'Selected std (class) does not exist');
  }
}

const schoolVisitController = {
  create: asyncHandler(async (req, res) => {
    const visit = readVisit(req.body);
    await validate(visit);

    const created = await school_visit.create(visit);
    const data = await school_visit.findByPk(created.id, { include: visitInclude });
    res.status(201).json({ success: true, message: 'School visit created', data });
  }),

  getAll: asyncHandler(async (req, res) => {
    const where = {};
    const std = toNumberOrNull(getQueryValue(req.query, 'std'));
    if (std) where.std = std;

    // Optional date range: ?visit_date_from=YYYY-MM-DD&visit_date_to=YYYY-MM-DD
    const from = readText(getQueryValue(req.query, 'visit_date_from'));
    const to = readText(getQueryValue(req.query, 'visit_date_to'));
    if ((from && !isValidDateOnly(from)) || (to && !isValidDateOnly(to))) {
      throw httpError(400, 'visit_date_from and visit_date_to must be in YYYY-MM-DD format');
    }
    if (from && to) where.visit_date = { [Op.between]: [from, to] };
    else if (from) where.visit_date = { [Op.gte]: from };
    else if (to) where.visit_date = { [Op.lte]: to };

    const searchFields = [
      'first_name',
      'last_name',
      'father_name',
      'father_contact',
      'mother_name',
      'mother_contact',
    ];
    const result = await getDataTable(req, school_visit, searchFields, where, visitInclude);
    res.json(result);
  }),

  getById: asyncHandler(async (req, res) => {
    const data = await school_visit.findByPk(req.params.id, { include: visitInclude });
    if (!data) throw httpError(404, 'School visit not found');
    res.json({ success: true, data });
  }),

  update: asyncHandler(async (req, res) => {
    const record = await school_visit.findByPk(req.params.id);
    if (!record) throw httpError(404, 'School visit not found');

    // Fields not sent keep their current value
    const visit = readVisit({ ...record.get({ plain: true }), ...req.body });
    await validate(visit);

    await record.update(visit);
    const data = await school_visit.findByPk(record.id, { include: visitInclude });
    res.json({ success: true, message: 'School visit updated', data });
  }),

  delete: asyncHandler(async (req, res) => {
    const record = await school_visit.findByPk(req.params.id);
    if (!record) throw httpError(404, 'School visit not found');

    await record.destroy();
    res.json({ success: true, message: 'School visit deleted' });
  }),
};

module.exports = schoolVisitController;
