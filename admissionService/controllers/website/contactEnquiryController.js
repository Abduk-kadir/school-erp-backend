const asyncHandler = require('express-async-handler');
const { contact_enquiry } = require('../../models');
const { getDataTable } = require('../../helper');

const ENQUIRY_STATUSES = ['New', 'Contacted', 'Resolved', 'Closed'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const httpError = (statusCode, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const getQueryValue = (query, name) => query[`filter[${name}]`] ?? query[name] ?? '';

const readText = (value) => (value === undefined || value === null ? '' : String(value).trim());

function readEnquiry(body) {
  return {
    name: readText(body.name),
    contact_no: readText(body.contact_no),
    email: readText(body.email),
    message: readText(body.message),
    enquiry_status: readText(body.enquiry_status) || 'New',
  };
}

function validate(enquiry) {
  const required = (value, label, max) => {
    if (!value) throw httpError(400, `${label} is required`);
    if (value.length > max) throw httpError(400, `${label} must be at most ${max} characters`);
  };
  required(enquiry.name, 'Name', 150);
  required(enquiry.message, 'Message', 500);
  required(enquiry.email, 'Email', 150);

  if (!/^\d{10}$/.test(enquiry.contact_no)) {
    throw httpError(400, 'Contact no must be a 10 digit number');
  }
  if (!EMAIL_PATTERN.test(enquiry.email)) {
    throw httpError(400, 'Email is not valid');
  }
  if (!ENQUIRY_STATUSES.includes(enquiry.enquiry_status)) {
    throw httpError(400, `Enquiry status must be one of: ${ENQUIRY_STATUSES.join(', ')}`);
  }
}

const contactEnquiryController = {
  create: asyncHandler(async (req, res) => {
    const enquiry = readEnquiry(req.body);
    validate(enquiry);

    const data = await contact_enquiry.create(enquiry);
    res.status(201).json({ success: true, message: 'Contact enquiry created', data });
  }),

  getAll: asyncHandler(async (req, res) => {
    const where = {};
    const status = getQueryValue(req.query, 'enquiry_status');
    if (status) {
      if (!ENQUIRY_STATUSES.includes(status)) {
        throw httpError(400, `Enquiry status must be one of: ${ENQUIRY_STATUSES.join(', ')}`);
      }
      where.enquiry_status = status;
    }

    const result = await getDataTable(req, contact_enquiry, ['name', 'contact_no', 'email', 'message'], where);
    res.json(result);
  }),

  getById: asyncHandler(async (req, res) => {
    const data = await contact_enquiry.findByPk(req.params.id);
    if (!data) throw httpError(404, 'Contact enquiry not found');
    res.json({ success: true, data });
  }),

  update: asyncHandler(async (req, res) => {
    const record = await contact_enquiry.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Contact enquiry not found');

    // Fields not sent keep their current value, so status alone can be updated
    const enquiry = readEnquiry({ ...record.get({ plain: true }), ...req.body });
    validate(enquiry);

    await record.update(enquiry);
    res.json({ success: true, message: 'Contact enquiry updated', data: record });
  }),

  delete: asyncHandler(async (req, res) => {
    const record = await contact_enquiry.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Contact enquiry not found');

    await record.destroy();
    res.json({ success: true, message: 'Contact enquiry deleted' });
  }),
};

module.exports = contactEnquiryController;
