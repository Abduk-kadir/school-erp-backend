const asyncHandler = require('express-async-handler');
const {
  assign_personality_question_answer_to_class,
  exam_scheme,
  exam_name,
  class_master,
  term,
  personality_question,
  sequelize,
} = require('../../models');
const { httpError, toNumberOrNull, getQueryValue } = require('./examHelper');

const include = [
  {
    model: exam_scheme,
    as: 'scheme',
    attributes: ['id', 'exam_name_id', 'class_id', 'term_id'],
    include: [
      { model: exam_name, as: 'examNameInfo', attributes: ['id', 'exam_name'] },
      { model: class_master, as: 'classInfo', attributes: ['id', 'class_name'] },
      { model: term, as: 'termInfo', attributes: ['id', 'term_name'] },
    ],
  },
  {
    model: personality_question,
    as: 'questionInfo',
    attributes: ['id', 'question'],
  },
];

function getRowsFromBody(body) {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.assignments)) return body.assignments;
  if (body && Array.isArray(body.rows)) return body.rows;
  if (body && Array.isArray(body.data)) return body.data;
  return null;
}

const assignPersonalityQuestionToClassController = {
  create: asyncHandler(async (req, res) => {
    const sharedSchemeId = toNumberOrNull(req.body.exam_scheme_id);
    const rowsInput = getRowsFromBody(req.body) ?? (req.body.question_id ? [req.body] : null);

    if (!rowsInput || !rowsInput.length) {
      throw httpError(400, 'Send an assignment or an array (assignments / rows / data)');
    }

    const rows = rowsInput.map((row, index) => {
      const exam_scheme_id = toNumberOrNull(row.exam_scheme_id) ?? sharedSchemeId;
      const question_id = toNumberOrNull(row.question_id);
      const sequence = toNumberOrNull(row.sequence) ?? index + 1;

      if (!exam_scheme_id || !question_id) {
        throw httpError(
          400,
          `Row ${index + 1}: exam_scheme_id and question_id are required`
        );
      }
      return { exam_scheme_id, question_id, sequence };
    });

    const schemeIds = [...new Set(rows.map((r) => r.exam_scheme_id))];
    const questionIds = [...new Set(rows.map((r) => r.question_id))];

    const [schemes, questions] = await Promise.all([
      exam_scheme.findAll({
        where: { id: schemeIds },
        attributes: ['id', 'class_id', 'term_id'],
        include: [
          { model: class_master, as: 'classInfo', attributes: ['id', 'class_name'] },
          { model: term, as: 'termInfo', attributes: ['id', 'term_name'] },
        ],
      }),
      personality_question.findAll({ where: { id: questionIds }, attributes: ['id'] }),
    ]);

    const schemeById = new Map(schemes.map((s) => [s.id, s]));
    const questionSet = new Set(questions.map((q) => q.id));

    for (const schemeId of schemeIds) {
      if (!schemeById.has(schemeId)) throw httpError(404, `Exam scheme ${schemeId} not found`);
    }
    for (const questionId of questionIds) {
      if (!questionSet.has(questionId)) throw httpError(404, `Question ${questionId} not found`);
    }

    for (const schemeId of schemeIds) {
      const alreadyAssigned = await assign_personality_question_answer_to_class.findOne({
        where: { exam_scheme_id: schemeId },
        attributes: ['id'],
      });
      if (alreadyAssigned) {
        const scheme = schemeById.get(schemeId);
        const className = scheme?.classInfo?.class_name || `class ${scheme?.class_id}`;
        const termName = scheme?.termInfo?.term_name || `term ${scheme?.term_id}`;
        throw httpError(
          409,
          `Personality questions already assigned to this class and term (${className}, ${termName})`
        );
      }
    }

    const seen = new Set();
    const newRows = [];
    for (const row of rows) {
      const key = `${row.exam_scheme_id}|${row.question_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      newRows.push(row);
    }

    const created = await assign_personality_question_answer_to_class.bulkCreate(newRows);
    const data = await assign_personality_question_answer_to_class.findAll({
      where: { id: created.map((r) => r.id) },
      include,
      order: [
        ['sequence', 'ASC'],
        ['id', 'ASC'],
      ],
    });

    res.status(201).json({
      success: true,
      message: `${data.length} personality question assignment(s) created`,
      count: data.length,
      data,
    });
  }),

  getAll: asyncHandler(async (req, res) => {
    const draw = parseInt(req.query.draw, 10) || 1;
    const start = Math.max(parseInt(req.query.start, 10) || 0, 0);
    const length = Math.max(parseInt(req.query.length, 10) || 10, 1);

    const filters = [];
    const replacements = { start, length };

    const exam_scheme_id = toNumberOrNull(
      getQueryValue(req.query, 'exam_scheme_id') || getQueryValue(req.query, 'examSchemeId')
    );
    if (exam_scheme_id) {
      filters.push('a.exam_scheme_id = :exam_scheme_id');
      replacements.exam_scheme_id = exam_scheme_id;
    }

    const search =
      req.query['search[value]'] ||
      req.query.search?.value ||
      String(getQueryValue(req.query, 'search') || '').trim();
    if (search) {
      filters.push(
        `(pq.question LIKE :search OR en.exam_name LIKE :search OR c.class_name LIKE :search OR t.term_name LIKE :search)`
      );
      replacements.search = `%${search}%`;
    }

    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const joinSql = `
      FROM assign_personality_question_answer_to_classes a
      LEFT JOIN exam_schemes es ON es.id = a.exam_scheme_id
      LEFT JOIN exam_names en ON en.id = es.exam_name_id
      LEFT JOIN class_masters c ON c.id = es.class_id
      LEFT JOIN terms t ON t.id = es.term_id
      LEFT JOIN personality_questions pq ON pq.id = a.question_id
    `;

    const [countRow] = await sequelize.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT a.exam_scheme_id
         ${joinSql}
         ${whereSql}
         GROUP BY a.exam_scheme_id
       ) grouped`,
      { replacements, type: sequelize.QueryTypes.SELECT }
    );
    const recordsFiltered = Number(countRow?.total || 0);

    const [totalRow] = await sequelize.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT exam_scheme_id
         FROM assign_personality_question_answer_to_classes
         GROUP BY exam_scheme_id
       ) all_groups`,
      { type: sequelize.QueryTypes.SELECT }
    );
    const recordsTotal = Number(totalRow?.total || 0);

    const pageGroups = await sequelize.query(
      `SELECT a.exam_scheme_id
       ${joinSql}
       ${whereSql}
       GROUP BY a.exam_scheme_id
       ORDER BY a.exam_scheme_id ASC
       LIMIT :length OFFSET :start`,
      { replacements, type: sequelize.QueryTypes.SELECT }
    );

    if (!pageGroups.length) {
      return res.json({ draw, recordsTotal, recordsFiltered, data: [] });
    }

    const schemeIds = pageGroups.map((g) => g.exam_scheme_id);
    const rows = await assign_personality_question_answer_to_class.findAll({
      where: { exam_scheme_id: schemeIds },
      include,
      order: [
        ['exam_scheme_id', 'ASC'],
        ['sequence', 'ASC'],
        ['id', 'ASC'],
      ],
    });

    const grouped = new Map();
    for (const row of rows) {
      const key = String(row.exam_scheme_id);
      if (!grouped.has(key)) {
        grouped.set(key, {
          exam_scheme_id: row.exam_scheme_id,
          scheme: row.scheme,
          questions: [],
        });
      }
      grouped.get(key).questions.push({
        id: row.id,
        question_id: row.question_id,
        sequence: row.sequence,
        question: row.questionInfo?.question || null,
        questionInfo: row.questionInfo,
      });
    }

    const data = pageGroups
      .map((g) => grouped.get(String(g.exam_scheme_id)))
      .filter(Boolean);

    res.json({ draw, recordsTotal, recordsFiltered, data });
  }),

  update: asyncHandler(async (req, res) => {
    const exam_scheme_id = toNumberOrNull(req.body.exam_scheme_id);
    const rowsInput = getRowsFromBody(req.body);

    if (!exam_scheme_id) throw httpError(400, 'exam_scheme_id is required');
    if (!rowsInput || !rowsInput.length) {
      throw httpError(400, 'Send an array of assignments (assignments / rows / data)');
    }

    const rows = [];
    const seen = new Set();
    for (let index = 0; index < rowsInput.length; index++) {
      const question_id = toNumberOrNull(rowsInput[index].question_id);
      const sequence = toNumberOrNull(rowsInput[index].sequence) ?? index + 1;
      if (!question_id) {
        throw httpError(400, `Row ${index + 1}: question_id is required`);
      }
      if (seen.has(question_id)) continue;
      seen.add(question_id);
      rows.push({ exam_scheme_id, question_id, sequence });
    }

    const questionIds = rows.map((r) => r.question_id);
    const [scheme, questions] = await Promise.all([
      exam_scheme.findByPk(exam_scheme_id, {
        attributes: ['id', 'class_id', 'term_id'],
        include: [
          { model: class_master, as: 'classInfo', attributes: ['id', 'class_name'] },
          { model: term, as: 'termInfo', attributes: ['id', 'term_name'] },
          { model: exam_name, as: 'examNameInfo', attributes: ['id', 'exam_name'] },
        ],
      }),
      personality_question.findAll({ where: { id: questionIds }, attributes: ['id', 'question'] }),
    ]);

    if (!scheme) throw httpError(404, `Exam scheme ${exam_scheme_id} not found`);

    const questionSet = new Set(questions.map((q) => q.id));
    for (const questionId of questionIds) {
      if (!questionSet.has(questionId)) throw httpError(404, `Question ${questionId} not found`);
    }

    const existing = await assign_personality_question_answer_to_class.findOne({
      where: { exam_scheme_id },
      attributes: ['id'],
    });
    if (!existing) {
      throw httpError(404, 'No personality questions assigned for this exam scheme');
    }

    await sequelize.transaction(async (transaction) => {
      await assign_personality_question_answer_to_class.destroy({
        where: { exam_scheme_id },
        transaction,
      });
      await assign_personality_question_answer_to_class.bulkCreate(rows, { transaction });
    });

    const saved = await assign_personality_question_answer_to_class.findAll({
      where: { exam_scheme_id },
      include,
      order: [
        ['sequence', 'ASC'],
        ['id', 'ASC'],
      ],
    });

    res.json({
      success: true,
      message: 'Personality question assignments updated',
      data: {
        exam_scheme_id,
        scheme,
        questions: saved.map((row) => ({
          id: row.id,
          question_id: row.question_id,
          sequence: row.sequence,
          question: row.questionInfo?.question || null,
          questionInfo: row.questionInfo,
        })),
      },
    });
  }),

  delete: asyncHandler(async (req, res) => {
    const record = await assign_personality_question_answer_to_class.findByPk(req.params.id);
    if (!record) throw httpError(404, 'Assignment not found');

    await record.destroy();
    res.json({ success: true, message: 'Assignment deleted' });
  }),
};

module.exports = assignPersonalityQuestionToClassController;
