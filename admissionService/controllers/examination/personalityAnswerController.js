const asyncHandler = require('express-async-handler');
const { Op } = require('sequelize');
const { personality_answer, class_master } = require('../../models');
const { httpError, toNumberOrNull, getQueryValue } = require('./examHelper');
const { getDataTable } = require('../../helper');

const include = [
  { model: class_master, as: 'classInfo', attributes: ['id', 'class_name'] },
];

function readAnswer(body) {
  const answer = String(body.answer ?? '').trim();
  if (!answer) throw httpError(400, 'Answer is required');
  return answer;
}

function readClassId(body) {
  const class_id = toNumberOrNull(body.class_id ?? body.class);
  if (!class_id) throw httpError(400, 'class_id is required');
  return class_id;
}

async function ensureUniqueAnswer(answer, class_id, excludeId) {
  const where = { answer, class_id };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  if (await personality_answer.findOne({ where })) {
    throw httpError(409, `Answer "${answer}" already exists for this class`);
  }
}

const personalityAnswerController = {
  create: asyncHandler(async (req, res) => {
    const answer = readAnswer(req.body);
    const class_id = readClassId(req.body);
    const sequence = toNumberOrNull(req.body.sequence);

    const classRow = await class_master.findByPk(class_id, { attributes: ['id'] });
    if (!classRow) throw httpError(404, `Class ${class_id} not found`);

    await ensureUniqueAnswer(answer, class_id);

    const data = await personality_answer.create({ answer, class_id, sequence });
    const created = await personality_answer.findByPk(data.id, { include });
    res.status(201).json({ success: true, message: 'Personality answer created', data: created });
  }),

  getAll: asyncHandler(async (req, res) => {
    const where = {};
    const class_id = toNumberOrNull(
      getQueryValue(req.query, 'class_id') || getQueryValue(req.query, 'classId')
    );
    if (class_id) where.class_id = class_id;

    const result = await getDataTable(
      req,
      personality_answer,
      ['answer', '$classInfo.class_name$'],
      where,
      include,
      [
        ['sequence', 'ASC'],
        ['id', 'ASC'],
      ]
    );
    res.json(result);
  }),

  update: asyncHandler(async (req, res) => {
    const record = await personality_answer.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Personality answer not found');

    const answer =
      req.body.answer !== undefined ? readAnswer(req.body) : record.answer;
    const class_id =
      req.body.class_id !== undefined || req.body.class !== undefined
        ? readClassId(req.body)
        : record.class_id;
    const sequence =
      req.body.sequence !== undefined
        ? toNumberOrNull(req.body.sequence)
        : record.sequence;

    if (class_id !== record.class_id) {
      const classRow = await class_master.findByPk(class_id, { attributes: ['id'] });
      if (!classRow) throw httpError(404, `Class ${class_id} not found`);
    }

    await ensureUniqueAnswer(answer, class_id, record.id);
    await record.update({ answer, class_id, sequence });

    const data = await personality_answer.findByPk(record.id, { include });
    res.json({ success: true, message: 'Personality answer updated', data });
  }),

  delete: asyncHandler(async (req, res) => {
    const record = await personality_answer.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Personality answer not found');

    await record.destroy();
    res.json({ success: true, message: 'Personality answer deleted' });
  }),
};

module.exports = personalityAnswerController;
