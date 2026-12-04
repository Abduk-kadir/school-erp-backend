const asyncHandler = require('express-async-handler');
const { Op } = require('sequelize');
const { month, working_day_assignment } = require('../../models');
const { httpError } = require('./examHelper');
const { getDataTable } = require('../../helper');

function readMonthName(body) {
  const name = String(body.month_name ?? body.month ?? '').trim();
  if (!name) throw httpError(400, 'Month name is required');
  if (name.length > 50) throw httpError(400, 'Month name must be at most 50 characters');
  return name;
}

async function ensureUniqueName(name, excludeId) {
  const where = { month_name: name };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  if (await month.findOne({ where })) {
    throw httpError(409, `Month "${name}" already exists`);
  }
}

const monthController = {
  create: asyncHandler(async (req, res) => {
    const month_name = readMonthName(req.body);
    await ensureUniqueName(month_name);

    const data = await month.create({ month_name });
    res.status(201).json({ success: true, message: 'Month created', data });
  }),

  getAll: asyncHandler(async (req, res) => {
    const result = await getDataTable(req, month, ['month_name']);
    res.json(result);
  }),

  update: asyncHandler(async (req, res) => {
    const record = await month.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Month not found');

    const month_name = readMonthName(req.body);
    await ensureUniqueName(month_name, record.id);

    await record.update({ month_name });
    res.json({ success: true, message: 'Month updated', data: record });
  }),

  delete: asyncHandler(async (req, res) => {
    const record = await month.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Month not found');

    const usedBy = await working_day_assignment.count({ where: { month_id: record.id } });
    if (usedBy) {
      throw httpError(409, `Month is used by ${usedBy} working day assignment(s) and cannot be deleted`);
    }

    await record.destroy();
    res.json({ success: true, message: 'Month deleted' });
  }),
};

module.exports = monthController;
