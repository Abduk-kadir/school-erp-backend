const asyncHandler = require('express-async-handler');
const { Op } = require('sequelize');
const {
  working_day_assignment,
  exam_scheme,
  exam_name,
  class_master,
  term,
  month,
  sequelize,
} = require('../../models');
const { httpError, toNumberOrNull, getQueryValue } = require('./examHelper');

const include = [
  {
    model: exam_scheme,
    as: 'scheme',
    attributes: ['id', 'exam_name_id', 'class_id', 'term_id'],
    include: [{ model: exam_name, as: 'examNameInfo', attributes: ['id', 'exam_name'] }],
  },
  {
    model: class_master,
    as: 'classInfo',
    attributes: ['id', 'class_name'],
  },
  {
    model: term,
    as: 'termInfo',
    attributes: ['id', 'term_name'],
  },
  {
    model: month,
    as: 'monthInfo',
    attributes: ['id', 'month_name'],
  },
];

function getRowsFromBody(body) {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.assignments)) return body.assignments;
  if (body && Array.isArray(body.rows)) return body.rows;
  if (body && Array.isArray(body.data)) return body.data;
  return null;
}

function readMonthId(row) {
  return toNumberOrNull(row.month_id ?? row.month);
}

const workingDayAssignmentController = {
  create: asyncHandler(async (req, res) => {
    const sharedSchemeId = toNumberOrNull(req.body.exam_scheme_id);
    const sharedClassId = toNumberOrNull(req.body.class_id ?? req.body.class);
    const sharedTermId = toNumberOrNull(req.body.term_id ?? req.body.term);
    const rowsInput = getRowsFromBody(req.body);

    if (!rowsInput || !rowsInput.length) {
      throw httpError(400, 'Send an array of assignments (assignments / rows / data)');
    }

    const rows = rowsInput.map((row, index) => {
      const exam_scheme_id = toNumberOrNull(row.exam_scheme_id) ?? sharedSchemeId;
      const class_id = toNumberOrNull(row.class_id ?? row.class) ?? sharedClassId;
      const term_id = toNumberOrNull(row.term_id ?? row.term) ?? sharedTermId;
      const month_id = readMonthId(row);

      if (!exam_scheme_id || !class_id || !term_id || !month_id) {
        throw httpError(
          400,
          `Row ${index + 1}: exam_scheme_id, class_id, term_id and month_id are required`
        );
      }
      return { exam_scheme_id, class_id, term_id, month_id };
    });

    const schemeIds = [...new Set(rows.map((r) => r.exam_scheme_id))];
    const classIds = [...new Set(rows.map((r) => r.class_id))];
    const termIds = [...new Set(rows.map((r) => r.term_id))];
    const monthIds = [...new Set(rows.map((r) => r.month_id))];

    const [schemes, classes, terms, months] = await Promise.all([
      exam_scheme.findAll({ where: { id: schemeIds }, attributes: ['id'] }),
      class_master.findAll({ where: { id: classIds }, attributes: ['id'] }),
      term.findAll({ where: { id: termIds }, attributes: ['id'] }),
      month.findAll({ where: { id: monthIds }, attributes: ['id'] }),
    ]);

    const schemeSet = new Set(schemes.map((s) => s.id));
    const classSet = new Set(classes.map((c) => c.id));
    const termSet = new Set(terms.map((t) => t.id));
    const monthSet = new Set(months.map((m) => m.id));

    for (const schemeId of schemeIds) {
      if (!schemeSet.has(schemeId)) throw httpError(404, `Exam scheme ${schemeId} not found`);
    }
    for (const classId of classIds) {
      if (!classSet.has(classId)) throw httpError(404, `Class ${classId} not found`);
    }
    for (const termId of termIds) {
      if (!termSet.has(termId)) throw httpError(404, `Term ${termId} not found`);
    }
    for (const monthId of monthIds) {
      if (!monthSet.has(monthId)) throw httpError(404, `Month ${monthId} not found`);
    }

    const existing = await working_day_assignment.findAll({
      where: {
        exam_scheme_id: schemeIds,
        class_id: classIds,
        term_id: termIds,
      },
      attributes: ['exam_scheme_id', 'class_id', 'term_id', 'month_id'],
      raw: true,
    });
    const existingKeys = new Set(
      existing.map((r) => `${r.exam_scheme_id}|${r.class_id}|${r.term_id}|${r.month_id}`)
    );

    const newRows = [];
    const seen = new Set();
    for (const row of rows) {
      const key = `${row.exam_scheme_id}|${row.class_id}|${row.term_id}|${row.month_id}`;
      if (existingKeys.has(key) || seen.has(key)) continue;
      seen.add(key);
      newRows.push(row);
    }

    if (!newRows.length) {
      throw httpError(409, 'All working day assignments already exist');
    }

    const created = await working_day_assignment.bulkCreate(newRows);
    const data = await working_day_assignment.findAll({
      where: { id: created.map((r) => r.id) },
      include,
      order: [['id', 'ASC']],
    });

    res.status(201).json({
      success: true,
      message: `${data.length} working day assignment(s) created`,
      count: data.length,
      data,
    });
  }),

  update: asyncHandler(async (req, res) => {
    const exam_scheme_id = toNumberOrNull(req.body.exam_scheme_id);
    const class_id = toNumberOrNull(req.body.class_id ?? req.body.class);
    const term_id = toNumberOrNull(req.body.term_id ?? req.body.term);
    const rowsInput = getRowsFromBody(req.body);

    if (!exam_scheme_id || !class_id || !term_id) {
      throw httpError(400, 'exam_scheme_id, class_id and term_id are required');
    }
    if (!rowsInput || !rowsInput.length) {
      throw httpError(400, 'Send an array of assignments (assignments / rows / data)');
    }

    const monthIds = [];
    const seen = new Set();
    for (let index = 0; index < rowsInput.length; index++) {
      const month_id = readMonthId(rowsInput[index]);
      if (!month_id) throw httpError(400, `Row ${index + 1}: month_id is required`);
      if (seen.has(month_id)) continue;
      seen.add(month_id);
      monthIds.push(month_id);
    }

    const [scheme, classRow, termRow, monthRows] = await Promise.all([
      exam_scheme.findByPk(exam_scheme_id, { attributes: ['id'] }),
      class_master.findByPk(class_id, { attributes: ['id'] }),
      term.findByPk(term_id, { attributes: ['id'] }),
      month.findAll({ where: { id: monthIds }, attributes: ['id'] }),
    ]);
    if (!scheme) throw httpError(404, `Exam scheme ${exam_scheme_id} not found`);
    if (!classRow) throw httpError(404, `Class ${class_id} not found`);
    if (!termRow) throw httpError(404, `Term ${term_id} not found`);

    const monthSet = new Set(monthRows.map((m) => m.id));
    for (const monthId of monthIds) {
      if (!monthSet.has(monthId)) throw httpError(404, `Month ${monthId} not found`);
    }

    const where = { exam_scheme_id, class_id, term_id };

    await sequelize.transaction(async (transaction) => {
      const existing = await working_day_assignment.findAll({
        where,
        attributes: ['id', 'month_id'],
        transaction,
      });
      const existingByMonthId = new Map(existing.map((row) => [Number(row.month_id), row]));
      const keepMonthIds = new Set(monthIds);

      const removeIds = existing
        .filter((row) => !keepMonthIds.has(Number(row.month_id)))
        .map((row) => row.id);
      if (removeIds.length) {
        await working_day_assignment.destroy({ where: { id: removeIds }, transaction });
      }

      const toCreate = monthIds
        .filter((month_id) => !existingByMonthId.has(month_id))
        .map((month_id) => ({ exam_scheme_id, class_id, term_id, month_id }));
      if (toCreate.length) {
        await working_day_assignment.bulkCreate(toCreate, { transaction });
      }
    });

    const rows = await working_day_assignment.findAll({
      where,
      include,
      order: [['id', 'ASC']],
    });

    res.json({
      success: true,
      message: 'Working day assignment updated',
      data: {
        exam_scheme_id,
        class_id,
        term_id,
        scheme: rows[0]?.scheme || null,
        classInfo: rows[0]?.classInfo || null,
        termInfo: rows[0]?.termInfo || null,
        months: rows.map((row) => row.monthInfo),
      },
    });
  }),

  getAll: asyncHandler(async (req, res) => {
    const draw = parseInt(req.query.draw, 10) || 1;
    const start = Math.max(parseInt(req.query.start, 10) || 0, 0);
    const length = Math.max(parseInt(req.query.length, 10) || 10, 1);

    const filters = [];
    const replacements = { start, length };

    const filterValues = {
      exam_scheme_id: toNumberOrNull(
        getQueryValue(req.query, 'exam_scheme_id') || getQueryValue(req.query, 'examSchemeId')
      ),
      class_id: toNumberOrNull(
        getQueryValue(req.query, 'class_id') || getQueryValue(req.query, 'classId')
      ),
      term_id: toNumberOrNull(
        getQueryValue(req.query, 'term_id') || getQueryValue(req.query, 'termId')
      ),
      month_id: toNumberOrNull(
        getQueryValue(req.query, 'month_id') || getQueryValue(req.query, 'monthId')
      ),
    };

    for (const [field, value] of Object.entries(filterValues)) {
      if (value) {
        filters.push(`w.${field} = :${field}`);
        replacements[field] = value;
      }
    }

    const search =
      req.query['search[value]'] ||
      req.query.search?.value ||
      String(getQueryValue(req.query, 'search') || '').trim();
    if (search) {
      filters.push(
        `(m.month_name LIKE :search OR c.class_name LIKE :search OR t.term_name LIKE :search OR en.exam_name LIKE :search)`
      );
      replacements.search = `%${search}%`;
    }

    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const joinSql = `
      FROM working_day_assignments w
      LEFT JOIN exam_schemes es ON es.id = w.exam_scheme_id
      LEFT JOIN exam_names en ON en.id = es.exam_name_id
      LEFT JOIN class_masters c ON c.id = w.class_id
      LEFT JOIN terms t ON t.id = w.term_id
      LEFT JOIN months m ON m.id = w.month_id
    `;

    const [countRow] = await sequelize.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT w.exam_scheme_id, w.class_id, w.term_id
         ${joinSql}
         ${whereSql}
         GROUP BY w.exam_scheme_id, w.class_id, w.term_id
       ) grouped`,
      { replacements, type: sequelize.QueryTypes.SELECT }
    );
    const recordsFiltered = Number(countRow?.total || 0);

    const [totalRow] = await sequelize.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT exam_scheme_id, class_id, term_id
         FROM working_day_assignments
         GROUP BY exam_scheme_id, class_id, term_id
       ) all_groups`,
      { type: sequelize.QueryTypes.SELECT }
    );
    const recordsTotal = Number(totalRow?.total || 0);

    const pageGroups = await sequelize.query(
      `SELECT w.exam_scheme_id, w.class_id, w.term_id
       ${joinSql}
       ${whereSql}
       GROUP BY w.exam_scheme_id, w.class_id, w.term_id
       ORDER BY w.exam_scheme_id ASC, w.class_id ASC, w.term_id ASC
       LIMIT :length OFFSET :start`,
      { replacements, type: sequelize.QueryTypes.SELECT }
    );

    if (!pageGroups.length) {
      return res.json({ draw, recordsTotal, recordsFiltered, data: [] });
    }

    const rows = await working_day_assignment.findAll({
      where: {
        [Op.or]: pageGroups.map((g) => ({
          exam_scheme_id: g.exam_scheme_id,
          class_id: g.class_id,
          term_id: g.term_id,
        })),
      },
      include,
      order: [
        ['exam_scheme_id', 'ASC'],
        ['class_id', 'ASC'],
        ['term_id', 'ASC'],
        ['id', 'ASC'],
      ],
    });

    const grouped = new Map();
    for (const row of rows) {
      const key = `${row.exam_scheme_id}|${row.class_id}|${row.term_id}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          exam_scheme_id: row.exam_scheme_id,
          class_id: row.class_id,
          term_id: row.term_id,
          scheme: row.scheme,
          classInfo: row.classInfo,
          termInfo: row.termInfo,
          months: [],
        });
      }
      grouped.get(key).months.push(row.monthInfo);
    }

    const data = pageGroups
      .map((g) => grouped.get(`${g.exam_scheme_id}|${g.class_id}|${g.term_id}`))
      .filter(Boolean);

    res.json({ draw, recordsTotal, recordsFiltered, data });
  }),
};

module.exports = workingDayAssignmentController;
