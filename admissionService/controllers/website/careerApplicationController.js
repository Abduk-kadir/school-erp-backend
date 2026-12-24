const fs = require('fs');
const path = require('path');
const asyncHandler = require('express-async-handler');
const { Op } = require('sequelize');
const { career_application } = require('../../models');
const { getDataTable } = require('../../helper');
const { UPLOAD_ROOT } = require('../../middlewares/multerConfig');

const APPLICATION_STATUSES = ['New', 'Reviewed', 'Shortlisted', 'Rejected', 'Selected'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

const readOptionalText = (value) => readText(value) || null;

// Resume path stored relative to uploads/, e.g. careerResumes/1735-123.pdf (served at /uploads/...)
const resumeRelativePath = (fileName) => `careerResumes/${fileName}`;

const removeResumeFile = async (relativePath) => {
  if (!relativePath) return;
  await fs.promises.unlink(path.join(UPLOAD_ROOT, relativePath)).catch(() => {});
};

// CA-YYYYMMDD-XXXXXX, retried on the rare chance of a clash
async function generateApplicationNo() {
  const now = new Date();
  const datePart = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  for (let attempt = 0; attempt < 5; attempt++) {
    const random = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
    const applicationNo = `CA-${datePart}-${random}`;
    if (!(await career_application.findOne({ where: { application_no: applicationNo } }))) {
      return applicationNo;
    }
  }
  throw httpError(500, 'Could not generate application no, please try again');
}

function readApplication(body) {
  return {
    post_applying_for: readText(body.post_applying_for),
    candidate_name: readText(body.candidate_name),
    age: toNumberOrNull(body.age),
    country_code: readText(body.country_code) || '+91',
    phone_number: readText(body.phone_number),
    email: readText(body.email),
    residential_address: readText(body.residential_address),
    experience: readText(body.experience),
    qualifications: readText(body.qualifications),
    subjects: readOptionalText(body.subjects),
    classes: readOptionalText(body.classes),
    achievements: readOptionalText(body.achievements),
    about_yourself: readText(body.about_yourself),
    application_status: readText(body.application_status) || 'New',
  };
}

function validate(application) {
  const required = (value, label, max) => {
    if (!value) throw httpError(400, `${label} is required`);
    if (max && value.length > max) throw httpError(400, `${label} must be at most ${max} characters`);
  };
  required(application.post_applying_for, 'Post applying for', 100);
  required(application.candidate_name, 'Candidate name', 150);
  required(application.residential_address, 'Residential address');
  required(application.experience, 'Experience', 100);
  required(application.qualifications, 'Qualifications');
  required(application.about_yourself, 'About yourself');

  if (!Number.isInteger(application.age) || application.age < 18 || application.age > 100) {
    throw httpError(400, 'Age must be a whole number between 18 and 100');
  }
  if (!/^\+\d{1,4}$/.test(application.country_code)) {
    throw httpError(400, 'Country code must look like +91');
  }
  if (!/^\d{6,15}$/.test(application.phone_number)) {
    throw httpError(400, 'Phone number must be 6 to 15 digits');
  }
  required(application.email, 'Email', 150);
  if (!EMAIL_PATTERN.test(application.email)) throw httpError(400, 'Email is not valid');

  if (!APPLICATION_STATUSES.includes(application.application_status)) {
    throw httpError(400, `Application status must be one of: ${APPLICATION_STATUSES.join(', ')}`);
  }
}

const careerApplicationController = {
  create: asyncHandler(async (req, res) => {
    try {
      if (!req.file) throw httpError(400, 'Resume file is required (field name: resume)');

      const application = readApplication(req.body);
      validate(application);

      const data = await career_application.create({
        ...application,
        application_no: await generateApplicationNo(),
        resume_original_name: req.file.originalname.slice(0, 255),
        resume_file_name: req.file.filename,
        resume_file_path: resumeRelativePath(req.file.filename),
        resume_mime_type: req.file.mimetype,
        resume_file_size: req.file.size,
      });
      res.status(201).json({ success: true, message: 'Career application submitted', data });
    } catch (err) {
      // Do not leave an uploaded resume behind when the application is rejected
      if (req.file) await removeResumeFile(resumeRelativePath(req.file.filename));
      throw err;
    }
  }),

  getAll: asyncHandler(async (req, res) => {
    const where = {};
    const status = getQueryValue(req.query, 'application_status');
    if (status) {
      if (!APPLICATION_STATUSES.includes(status)) {
        throw httpError(400, `Application status must be one of: ${APPLICATION_STATUSES.join(', ')}`);
      }
      where.application_status = status;
    }
    const post = readText(getQueryValue(req.query, 'post_applying_for'));
    if (post) where.post_applying_for = { [Op.like]: `%${post}%` };

    const searchFields = ['application_no', 'candidate_name', 'phone_number', 'email', 'post_applying_for'];
    const result = await getDataTable(req, career_application, searchFields, where);
    res.json(result);
  }),

  getById: asyncHandler(async (req, res) => {
    const data = await career_application.findByPk(req.params.id);
    if (!data) throw httpError(404, 'Career application not found');
    res.json({ success: true, data });
  }),

  // Status-only update for admin review; application_no is generated once and never changes
  updateStatus: asyncHandler(async (req, res) => {
    const record = await career_application.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Career application not found');

    const status = readText(req.body.application_status);
    if (!APPLICATION_STATUSES.includes(status)) {
      throw httpError(400, `Application status must be one of: ${APPLICATION_STATUSES.join(', ')}`);
    }

    await record.update({ application_status: status });
    res.json({ success: true, message: 'Career application status updated', data: record });
  }),

  update: asyncHandler(async (req, res) => {
    const record = await career_application.findByPk(req.params.id);
    if (!record) {
      if (req.file) await removeResumeFile(resumeRelativePath(req.file.filename));
      throw httpError(404, 'Career application not found');
    }

    try {
      // Fields not sent keep their current value
      const application = readApplication({ ...record.get({ plain: true }), ...req.body });
      validate(application);

      const resume = req.file
        ? {
            resume_original_name: req.file.originalname.slice(0, 255),
            resume_file_name: req.file.filename,
            resume_file_path: resumeRelativePath(req.file.filename),
            resume_mime_type: req.file.mimetype,
            resume_file_size: req.file.size,
          }
        : {};
      const oldResumePath = record.resume_file_path;

      await record.update({ ...application, ...resume });
      if (req.file && oldResumePath !== record.resume_file_path) await removeResumeFile(oldResumePath);

      res.json({ success: true, message: 'Career application updated', data: record });
    } catch (err) {
      if (req.file) await removeResumeFile(resumeRelativePath(req.file.filename));
      throw err;
    }
  }),

  delete: asyncHandler(async (req, res) => {
    const record = await career_application.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Career application not found');

    const resumePath = record.resume_file_path;
    await record.destroy();
    await removeResumeFile(resumePath);
    res.json({ success: true, message: 'Career application deleted' });
  }),
};

module.exports = careerApplicationController;
