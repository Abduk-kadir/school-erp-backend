const asyncHandler = require('express-async-handler');
const { Op } = require('sequelize');
const {
  assign_personality_answer_to_student,
  exam_scheme,
  exam_name,
  personality_question,
  personality_answer,
  par_student_personal_information,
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
    model: personality_question,
    as: 'questionInfo',
    attributes: ['id', 'question'],
  },
  {
    model: personality_answer,
    as: 'answerInfo',
    attributes: ['id', 'answer', 'class_id', 'sequence'],
  },
  {
    model: par_student_personal_information,
    as: 'student',
    attributes: ['id', 'reg_no', 'rollnumber', 'first_name', 'last_name', 'father_name'],
  },
];

function getRowsFromBody(body) {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.assignments)) return body.assignments;
  if (body && Array.isArray(body.rows)) return body.rows;
  if (body && Array.isArray(body.data)) return body.data;
  return null;
}

const assignPersonalityAnswerToStudentController = {
  create: asyncHandler(async (req, res) => {
    const sharedSchemeId = toNumberOrNull(req.body.exam_scheme_id);
    const sharedRegNo = toNumberOrNull(req.body.reg_no);
    const rowsInput = getRowsFromBody(req.body);

    if (!rowsInput || !rowsInput.length) {
      throw httpError(400, 'Send an array of assignments (assignments / rows / data)');
    }

    const rows = rowsInput.map((row, index) => {
      const exam_scheme_id = toNumberOrNull(row.exam_scheme_id) ?? sharedSchemeId;
      const reg_no = toNumberOrNull(row.reg_no) ?? sharedRegNo;
      const question_id = toNumberOrNull(row.question_id);
      const answer_id = toNumberOrNull(row.answer_id);

      if (!exam_scheme_id || !reg_no || !question_id || !answer_id) {
        throw httpError(
          400,
          `Row ${index + 1}: exam_scheme_id, reg_no, question_id and answer_id are required`
        );
      }
      return { exam_scheme_id, reg_no, question_id, answer_id };
    });

    const schemeIds = [...new Set(rows.map((r) => r.exam_scheme_id))];
    const regNos = [...new Set(rows.map((r) => r.reg_no))];
    const questionIds = [...new Set(rows.map((r) => r.question_id))];
    const answerIds = [...new Set(rows.map((r) => r.answer_id))];

    const [schemes, students, questions, answers] = await Promise.all([
      exam_scheme.findAll({ where: { id: schemeIds }, attributes: ['id'] }),
      par_student_personal_information.findAll({
        where: { reg_no: regNos },
        attributes: ['reg_no'],
      }),
      personality_question.findAll({ where: { id: questionIds }, attributes: ['id'] }),
      personality_answer.findAll({ where: { id: answerIds }, attributes: ['id'] }),
    ]);

    const schemeSet = new Set(schemes.map((s) => s.id));
    const studentSet = new Set(students.map((s) => Number(s.reg_no)));
    const questionSet = new Set(questions.map((q) => q.id));
    const answerSet = new Set(answers.map((a) => a.id));

    for (const schemeId of schemeIds) {
      if (!schemeSet.has(schemeId)) throw httpError(404, `Exam scheme ${schemeId} not found`);
    }
    for (const regNo of regNos) {
      if (!studentSet.has(Number(regNo))) throw httpError(404, `Student not found for reg_no ${regNo}`);
    }
    for (const questionId of questionIds) {
      if (!questionSet.has(questionId)) throw httpError(404, `Question ${questionId} not found`);
    }
    for (const answerId of answerIds) {
      if (!answerSet.has(answerId)) throw httpError(404, `Answer ${answerId} not found`);
    }

    const existing = await assign_personality_answer_to_student.findAll({
      where: {
        exam_scheme_id: schemeIds,
        reg_no: regNos,
        question_id: questionIds,
      },
      attributes: ['exam_scheme_id', 'reg_no', 'question_id'],
      raw: true,
    });
    const existingKeys = new Set(
      existing.map((r) => `${r.exam_scheme_id}|${r.reg_no}|${r.question_id}`)
    );

    const newRows = [];
    const seen = new Set();
    for (const row of rows) {
      const key = `${row.exam_scheme_id}|${row.reg_no}|${row.question_id}`;
      if (existingKeys.has(key) || seen.has(key)) continue;
      seen.add(key);
      newRows.push(row);
    }

    if (!newRows.length) {
      throw httpError(409, 'All personality answers are already assigned for the given students');
    }

    const created = await assign_personality_answer_to_student.bulkCreate(newRows);
    const data = await assign_personality_answer_to_student.findAll({
      where: { id: created.map((r) => r.id) },
      include,
      order: [['id', 'ASC']],
    });

    res.status(201).json({
      success: true,
      message: `${data.length} personality answer assignment(s) created`,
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
    const class_id = toNumberOrNull(
      getQueryValue(req.query, 'class_id') || getQueryValue(req.query, 'classId')
    );
    const term_id = toNumberOrNull(
      getQueryValue(req.query, 'term_id') || getQueryValue(req.query, 'termId')
    );
    const division_id = toNumberOrNull(
      getQueryValue(req.query, 'division_id') || getQueryValue(req.query, 'divisionId')
    );
    const reg_no = toNumberOrNull(
      getQueryValue(req.query, 'reg_no') || getQueryValue(req.query, 'regNo')
    );

    if (exam_scheme_id) {
      filters.push('apas.exam_scheme_id = :exam_scheme_id');
      replacements.exam_scheme_id = exam_scheme_id;
    }
    if (class_id) {
      filters.push('p.class = :class_id');
      replacements.class_id = class_id;
    }
    if (division_id) {
      filters.push('p.division = :division_id');
      replacements.division_id = division_id;
    }
    if (term_id) {
      filters.push('es.term_id = :term_id');
      replacements.term_id = term_id;
    }
    if (reg_no) {
      filters.push('apas.reg_no = :reg_no');
      replacements.reg_no = reg_no;
    }

    const search =
      req.query['search[value]'] ||
      req.query.search?.value ||
      String(getQueryValue(req.query, 'search') || '').trim();
    if (search) {
      filters.push(
        `(p.first_name LIKE :search OR p.last_name LIKE :search OR p.father_name LIKE :search OR CAST(apas.reg_no AS CHAR) LIKE :search OR pq.question LIKE :search OR pa.answer LIKE :search)`
      );
      replacements.search = `%${search}%`;
    }

    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const joinSql = `
      FROM assign_personality_answer_to_students apas
      LEFT JOIN par_student_personal_informations p ON p.reg_no = apas.reg_no
      LEFT JOIN exam_schemes es ON es.id = apas.exam_scheme_id
      LEFT JOIN personality_questions pq ON pq.id = apas.question_id
      LEFT JOIN personality_answers pa ON pa.id = apas.answer_id
    `;

    const [countRow] = await sequelize.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT apas.exam_scheme_id, apas.reg_no
         ${joinSql}
         ${whereSql}
         GROUP BY apas.exam_scheme_id, apas.reg_no
       ) grouped`,
      { replacements, type: sequelize.QueryTypes.SELECT }
    );
    const recordsFiltered = Number(countRow?.total || 0);

    const [totalRow] = await sequelize.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT exam_scheme_id, reg_no
         FROM assign_personality_answer_to_students
         GROUP BY exam_scheme_id, reg_no
       ) all_groups`,
      { type: sequelize.QueryTypes.SELECT }
    );
    const recordsTotal = Number(totalRow?.total || 0);

    const pageGroups = await sequelize.query(
      `SELECT apas.exam_scheme_id, apas.reg_no
       ${joinSql}
       ${whereSql}
       GROUP BY apas.exam_scheme_id, apas.reg_no
       ORDER BY apas.reg_no ASC, apas.exam_scheme_id ASC
       LIMIT :length OFFSET :start`,
      { replacements, type: sequelize.QueryTypes.SELECT }
    );

    if (!pageGroups.length) {
      return res.json({ draw, recordsTotal, recordsFiltered, data: [] });
    }

    const regNos = [...new Set(pageGroups.map((g) => g.reg_no))];
    const students = await par_student_personal_information.findAll({
      where: { reg_no: regNos },
      attributes: ['id', 'reg_no', 'rollnumber', 'first_name', 'last_name', 'father_name'],
    });
    const studentByRegNo = new Map(students.map((s) => [String(s.reg_no), s]));

    const assignmentRows = await assign_personality_answer_to_student.findAll({
      where: {
        [Op.or]: pageGroups.map((g) => ({
          exam_scheme_id: g.exam_scheme_id,
          reg_no: g.reg_no,
        })),
      },
      include: [
        {
          model: personality_question,
          as: 'questionInfo',
          attributes: ['id', 'question'],
        },
        {
          model: personality_answer,
          as: 'answerInfo',
          attributes: ['id', 'answer', 'class_id', 'sequence'],
        },
      ],
      order: [
        [{ model: personality_answer, as: 'answerInfo' }, 'sequence', 'ASC'],
        ['id', 'ASC'],
      ],
    });

    const grouped = new Map();
    for (const g of pageGroups) {
      const key = `${g.exam_scheme_id}|${g.reg_no}`;
      const student = studentByRegNo.get(String(g.reg_no));
      grouped.set(key, {
        exam_scheme_id: g.exam_scheme_id,
        id: student?.id || null,
        reg_no: g.reg_no,
        rollnumber: student?.rollnumber ?? null,
        first_name: student?.first_name || null,
        last_name: student?.last_name || null,
        father_name: student?.father_name || null,
        assignments: [],
      });
    }

    for (const row of assignmentRows) {
      const key = `${row.exam_scheme_id}|${row.reg_no}`;
      const student = grouped.get(key);
      if (!student) continue;
      student.assignments.push({
        id: row.id,
        exam_scheme_id: row.exam_scheme_id,
        question_id: row.question_id,
        answer_id: row.answer_id,
        question: row.questionInfo?.question || null,
        answer: row.answerInfo?.answer || null,
        answer_sequence: row.answerInfo?.sequence ?? null,
        questionInfo: row.questionInfo,
        answerInfo: row.answerInfo,
      });
    }

    const data = pageGroups
      .map((g) => grouped.get(`${g.exam_scheme_id}|${g.reg_no}`))
      .filter(Boolean);

    res.json({ draw, recordsTotal, recordsFiltered, data });
  }),

  update: asyncHandler(async (req, res) => {
    const exam_scheme_id = toNumberOrNull(req.body.exam_scheme_id);
    const reg_no = toNumberOrNull(req.body.reg_no);
    const rowsInput = getRowsFromBody(req.body);

    if (!exam_scheme_id || !reg_no) {
      throw httpError(400, 'exam_scheme_id and reg_no are required');
    }
    if (!rowsInput || !rowsInput.length) {
      throw httpError(400, 'Send an array of assignments (assignments / rows / data)');
    }

    const rows = [];
    const seen = new Set();
    for (let index = 0; index < rowsInput.length; index++) {
      const question_id = toNumberOrNull(rowsInput[index].question_id);
      const answer_id = toNumberOrNull(rowsInput[index].answer_id);
      if (!question_id || !answer_id) {
        throw httpError(400, `Row ${index + 1}: question_id and answer_id are required`);
      }
      if (seen.has(question_id)) continue;
      seen.add(question_id);
      rows.push({ exam_scheme_id, reg_no, question_id, answer_id });
    }

    const questionIds = rows.map((r) => r.question_id);
    const answerIds = [...new Set(rows.map((r) => r.answer_id))];

    const [scheme, student, questions, answers] = await Promise.all([
      exam_scheme.findByPk(exam_scheme_id, { attributes: ['id'] }),
      par_student_personal_information.findOne({
        where: { reg_no },
        attributes: ['id', 'reg_no', 'rollnumber', 'first_name', 'last_name', 'father_name'],
      }),
      personality_question.findAll({ where: { id: questionIds }, attributes: ['id'] }),
      personality_answer.findAll({ where: { id: answerIds }, attributes: ['id'] }),
    ]);

    if (!scheme) throw httpError(404, `Exam scheme ${exam_scheme_id} not found`);
    if (!student) throw httpError(404, `Student not found for reg_no ${reg_no}`);

    const questionSet = new Set(questions.map((q) => q.id));
    const answerSet = new Set(answers.map((a) => a.id));
    for (const questionId of questionIds) {
      if (!questionSet.has(questionId)) throw httpError(404, `Question ${questionId} not found`);
    }
    for (const answerId of answerIds) {
      if (!answerSet.has(answerId)) throw httpError(404, `Answer ${answerId} not found`);
    }

    const existing = await assign_personality_answer_to_student.findOne({
      where: { exam_scheme_id, reg_no },
      attributes: ['id'],
    });
    if (!existing) {
      throw httpError(404, 'No personality answers assigned for this student and exam scheme');
    }

    await sequelize.transaction(async (transaction) => {
      await assign_personality_answer_to_student.destroy({
        where: { exam_scheme_id, reg_no },
        transaction,
      });
      await assign_personality_answer_to_student.bulkCreate(rows, { transaction });
    });

    const saved = await assign_personality_answer_to_student.findAll({
      where: { exam_scheme_id, reg_no },
      include,
      order: [
        [{ model: personality_answer, as: 'answerInfo' }, 'sequence', 'ASC'],
        ['id', 'ASC'],
      ],
    });

    res.json({
      success: true,
      message: 'Personality answer assignments updated',
      data: {
        exam_scheme_id,
        reg_no,
        student,
        assignments: saved.map((row) => ({
          id: row.id,
          exam_scheme_id: row.exam_scheme_id,
          question_id: row.question_id,
          answer_id: row.answer_id,
          question: row.questionInfo?.question || null,
          answer: row.answerInfo?.answer || null,
          answer_sequence: row.answerInfo?.sequence ?? null,
          questionInfo: row.questionInfo,
          answerInfo: row.answerInfo,
        })),
      },
    });
  }),

  getOneStudentForPersonalityAnswer: asyncHandler(async (req, res) => {

    const exam_scheme_id = toNumberOrNull(req.query.exam_scheme_id);
    const class_id = toNumberOrNull(req.query.class_id);
    const term_id = toNumberOrNull(req.query.term_id);
    const division_id = toNumberOrNull(req.query.division_id);

    if (!exam_scheme_id || !class_id || !term_id || !division_id) {
      throw httpError(400, 'exam_scheme_id, class_id, term_id and division_id are required');
    }

    const students = await par_student_personal_information.findAll({
      where: { class: class_id, division: division_id },
      attributes: ['id', 'reg_no', 'rollnumber', 'first_name', 'last_name', 'father_name'],
      order: [['rollnumber', 'ASC']],
    });

    if (!students.length) throw httpError(404, 'No student found for this exam Scheme');

    let selectedstudent = null;
    for (const student of students) {
      const alreadyAssigned = await assign_personality_answer_to_student.findOne({
        where: { exam_scheme_id, reg_no: student.reg_no },
      });
      if (alreadyAssigned) continue;
      selectedstudent = student;
      break;
    }

    if (!selectedstudent) {
      throw httpError(404, 'all student have assigned personality answer');
    }

    res.json({
      success: true,
      message: 'Student found for personality answer',
      data: {
        student: selectedstudent,
      },
    });
  }),
};

module.exports = assignPersonalityAnswerToStudentController;
