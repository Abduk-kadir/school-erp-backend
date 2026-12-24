const asyncHandler = require('express-async-handler');
const { admission_enquiry, class_master } = require('../../models');
const { getDataTable } = require('../../helper');

const ENQUIRY_STATUSES = ['New', 'Contacted', 'Visited', 'Admitted', 'Rejected'];

const enquiryInclude = [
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

function readEnquiry(body) {
  const message = readText(body.message);
  return {
    first_name: readText(body.first_name),
    last_name: readText(body.last_name),
    std: toNumberOrNull(body.std ?? body.class_id),
    father_name: readText(body.father_name),
    father_contact: readText(body.father_contact),
    mother_name: readText(body.mother_name),
    mother_contact: readText(body.mother_contact),
    message: message || null,
    enquiry_status: readText(body.enquiry_status) || 'New',
  };
}

async function validate(enquiry) {
  const required = (value, label, max) => {
    if (!value) throw httpError(400, `${label} is required`);
    if (value.length > max) throw httpError(400, `${label} must be at most ${max} characters`);
  };
  required(enquiry.first_name, 'First name', 100);
  required(enquiry.last_name, 'Last name', 100);
  required(enquiry.father_name, 'Father name', 150);
  required(enquiry.mother_name, 'Mother name', 150);

  if (!/^\d{10}$/.test(enquiry.father_contact)) {
    throw httpError(400, 'Father contact must be a 10 digit number');
  }
  if (!/^\d{10}$/.test(enquiry.mother_contact)) {
    throw httpError(400, 'Mother contact must be a 10 digit number');
  }
  if (enquiry.message && enquiry.message.length > 500) {
    throw httpError(400, 'Message must be at most 500 characters');
  }
  if (!ENQUIRY_STATUSES.includes(enquiry.enquiry_status)) {
    throw httpError(400, `Enquiry status must be one of: ${ENQUIRY_STATUSES.join(', ')}`);
  }

  if (!enquiry.std) throw httpError(400, 'Std (class) is required');
  if (!(await class_master.findByPk(enquiry.std))) {
    throw httpError(400, 'Selected std (class) does not exist');
  }
}

const admissionEnquiryController = {
  create: asyncHandler(async (req, res) => {
    const enquiry = readEnquiry(req.body);
    await validate(enquiry);

    const created = await admission_enquiry.create(enquiry);
    const data = await admission_enquiry.findByPk(created.id, { include: enquiryInclude });
    res.status(201).json({ success: true, message: 'Admission enquiry created', data });
  }),

  getAll: asyncHandler(async (req, res) => {
    const where = {};
    const std = toNumberOrNull(getQueryValue(req.query, 'std'));
    if (std) where.std = std;
    const status = getQueryValue(req.query, 'enquiry_status');
    if (status) {
      if (!ENQUIRY_STATUSES.includes(status)) {
        throw httpError(400, `Enquiry status must be one of: ${ENQUIRY_STATUSES.join(', ')}`);
      }
      where.enquiry_status = status;
    }

    const searchFields = [
      'first_name',
      'last_name',
      'father_name',
      'father_contact',
      'mother_name',
      'mother_contact',
    ];
    const result = await getDataTable(req, admission_enquiry, searchFields, where, enquiryInclude);
    res.json(result);
  }),

  getById: asyncHandler(async (req, res) => {
    const data = await admission_enquiry.findByPk(req.params.id, { include: enquiryInclude });
    if (!data) throw httpError(404, 'Admission enquiry not found');
    res.json({ success: true, data });
  }),

  update: asyncHandler(async (req, res) => {
    const record = await admission_enquiry.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Admission enquiry not found');

    // Fields not sent keep their current value, so status alone can be updated
    const current = record.get({ plain: true });
    const merged = { ...current, ...req.body };
    if (req.body.enquiry_status === undefined) merged.enquiry_status = current.enquiry_status;
    const enquiry = readEnquiry(merged);
    await validate(enquiry);

    await record.update(enquiry);
    const data = await admission_enquiry.findByPk(record.id, { include: enquiryInclude });
    res.json({ success: true, message: 'Admission enquiry updated', data });
  }),

  delete: asyncHandler(async (req, res) => {
    const record = await admission_enquiry.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Admission enquiry not found');

    await record.destroy();
    res.json({ success: true, message: 'Admission enquiry deleted' });
  }),
};

module.exports = admissionEnquiryController;
