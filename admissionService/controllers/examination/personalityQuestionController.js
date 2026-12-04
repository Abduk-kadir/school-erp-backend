const asyncHandler = require('express-async-handler');
const { Op } = require('sequelize');
const { personality_question } = require('../../models');
const { httpError } = require('./examHelper');
const { getDataTable } = require('../../helper');

function readQuestion(body) {
  const question = String(body.question ?? '').trim();
  if (!question) throw httpError(400, 'Question is required');
  return question;
}

async function ensureUniqueQuestion(question, excludeId) {
  const where = { question };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  if (await personality_question.findOne({ where })) {
    throw httpError(409, `Question "${question}" already exists`);
  }
}

const personalityQuestionController = {
  create: asyncHandler(async (req, res) => {
    const question = readQuestion(req.body);
    await ensureUniqueQuestion(question);

    const data = await personality_question.create({ question });
    res.status(201).json({ success: true, message: 'Personality question created', data });
  }),

  getAll: asyncHandler(async (req, res) => {
    const result = await getDataTable(req, personality_question, ['question']);
    res.json(result);
  }),

  update: asyncHandler(async (req, res) => {
    const record = await personality_question.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Personality question not found');

    const question = readQuestion(req.body);
    await ensureUniqueQuestion(question, record.id);

    await record.update({ question });
    res.json({ success: true, message: 'Personality question updated', data: record });
  }),

  delete: asyncHandler(async (req, res) => {
    const record = await personality_question.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Personality question not found');

    await record.destroy();
    res.json({ success: true, message: 'Personality question deleted' });
  }),
};

module.exports = personalityQuestionController;
