const { Op } = require('sequelize');
const {
  feedback_que_assignment_setting: Assignment,
  feedback_form: FeedbackForms,
  feedback_submission: Submission,
  feedback_question: FeedbackQuestions,
  class_master: Class,
  division_master: Division,
  StaffRegistration: Teacher,
  Subject,
  par_student_personal_information: Student,
  sequelize,
} = require('../../models');
const {
  handleError,
  validateId,
  getPagination,
  parseFilters,
  staffFullName,
  parseQuestionIds,
  normalizeFeedbackType,
  getStudentSubjectIds,
} = require('../../utils/feedbackSystemHelper');

function validatePositiveId(value, label, required = true) {
  if (!required && (value === undefined || value === null || value === '')) return null;

  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`Please select a valid ${label}.`);
  }
  return id;
}

async function validateAssignment(body) {
  const feedbackFormId = validatePositiveId(body.form_id, 'feedback form');
  const form = await FeedbackForms.findByPk(feedbackFormId);
  if (!form) throw new Error('The selected feedback form does not exist.');

  const feedbackType = normalizeFeedbackType(form);
  const optionalAudience = ['teacher', 'parent'].includes(feedbackType);
  const requiresClassDivision = !optionalAudience;
  const requiresTeacher = !optionalAudience;

  const getOptionalId = (value, fieldName, required) => {
    if (value === undefined || value === null || String(value).trim() === '') {
      if (required) throw new Error(`Please select a valid ${fieldName}.`);
      return null;
    }
    return validatePositiveId(value, fieldName);
  };

  const classId = getOptionalId(body.class_id, 'class', requiresClassDivision);
  const divisionId = getOptionalId(body.division_id, 'division', requiresClassDivision);
  const teacherId = getOptionalId(body.teacher_id, 'teacher', requiresTeacher);
  const subjectId = getOptionalId(body.subject_id, 'subject', false);

  if (requiresTeacher && !teacherId) {
    throw new Error('Teacher selection is mandatory for Student feedback.');
  }

  const questionIds = parseQuestionIds(body.question_ids);
  if (!questionIds.length) throw new Error('Please select at least one question.');

  if (
    questionIds.some(
      (id) => !/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))
    )
  ) {
    throw new Error('Invalid question ID list.');
  }

  const status = String(body.status || 'active').toLowerCase();
  if (!['active', 'inactive'].includes(status)) {
    throw new Error('Status must be active or inactive.');
  }

  return {
    payload: {
      form_id: feedbackFormId,
      class_id: classId,
      division_id: divisionId,
      subject_id: subjectId,
      teacher_id: teacherId,
      question_ids: questionIds.join(','),
      status,
    },
  };
}

function handleValidationError(res, error, fallback) {
  if (error?.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      success: false,
      message: 'This question assignment already exists.',
    });
  }

  if (error?.name === 'SequelizeValidationError') {
    return res.status(400).json({
      success: false,
      message: error.errors?.[0]?.message || error.message,
    });
  }

  return res.status(400).json({
    success: false,
    message: error?.message || fallback,
  });
}

function normalizeNullableId(value) {
  return value === undefined || value === null || String(value).trim() === ''
    ? null
    : Number(value);
}

function collectDivisionIds(body) {
  return [
    ...new Set(
      (Array.isArray(body.division_ids)
        ? body.division_ids
        : body.division_id !== undefined && body.division_id !== null && body.division_id !== ''
          ? [body.division_id]
          : []
      )
        .filter((id) => id !== null && id !== undefined && String(id).trim() !== '')
        .map((id) => String(id).trim())
    ),
  ];
}

async function syncAssignmentRespondents(assignment, transaction) {
  const form = await FeedbackForms.findByPk(assignment.form_id, { transaction });
  if (!form) throw new Error(`Feedback form ${assignment.form_id} was not found.`);

  const feedbackType = normalizeFeedbackType(form);
  let created = 0;
  let existing = 0;
  let eligible = 0;

  const createIfMissing = async (where, defaults) => {
    const [, wasCreated] = await Submission.findOrCreate({ where, defaults, transaction });
    if (wasCreated) created += 1;
    else existing += 1;
  };

  if (feedbackType === 'teacher') {
    if (!assignment.teacher_id) {
      throw new Error('Teacher feedback assignment requires teacher_id.');
    }

    eligible = 1;
    await createIfMissing(
      {
        form_id: assignment.form_id,
        setting_id: assignment.id,
        student_id: null,
        teacher_id: assignment.teacher_id,
      },
      {
        form_id: assignment.form_id,
        setting_id: assignment.id,
        student_id: null,
        teacher_id: assignment.teacher_id,
        submission_status: 'in_progress',
        started_at: null,
        submitted_at: null,
      }
    );

    return { created, existing, eligible };
  }

  if (feedbackType !== 'student' && feedbackType !== 'parent') {
    throw new Error(`Unsupported feedback_type: ${form.feedback_type}`);
  }

  if (!assignment.class_id || !assignment.division_id) {
    throw new Error('Student and Parent feedback assignments require class_id and division_id.');
  }

  const students = await Student.findAll({
    where: { class: assignment.class_id, division: assignment.division_id },
    attributes: ['id', 'reg_no'],
    transaction,
    raw: true,
  });

  if (!students.length) return { created, existing, eligible: 0 };

  for (const student of students) {
    if (!student.id) continue;

    if (assignment.subject_id != null) {
      const subjectIds = await getStudentSubjectIds(student, assignment.class_id);
      if (!subjectIds.has(String(assignment.subject_id))) continue;
    }

    eligible += 1;
    await createIfMissing(
      {
        form_id: assignment.form_id,
        setting_id: assignment.id,
        student_id: student.id,
        teacher_id: assignment.teacher_id,
      },
      {
        form_id: assignment.form_id,
        setting_id: assignment.id,
        student_id: student.id,
        teacher_id: assignment.teacher_id,
        submission_status: 'in_progress',
        started_at: null,
        submitted_at: null,
      }
    );
  }

  return { created, existing, eligible };
}

const feedbackQuestionAssignmentController = {
  getQuestionAssignments: async (req, res) => {
    try {
      const { page, size } = getPagination(req.query);
      const search = String(req.query.search || '').trim();
      const allowedSortFields = [
        'id',
        'form_id',
        'class_id',
        'division_id',
        'subject_id',
        'teacher_id',
        'status',
      ];
      const requestedSortField = String(req.query.sortField || 'id');
      const sortField = allowedSortFields.includes(requestedSortField) ? requestedSortField : 'id';
      const sortOrder = String(req.query.sortOrder || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

      const parsed = parseFilters(req.query.filters, { invalidAsEmpty: true });
      const filters = parsed.filters || {};
      const where = {};

      if (search) {
        const searchConditions = [
          { question_ids: { [Op.like]: `%${search}%` } },
          { status: { [Op.like]: `%${search}%` } },
        ];

        if (/^\d+$/.test(search)) {
          const numericSearch = Number(search);
          searchConditions.push(
            { id: numericSearch },
            { form_id: numericSearch },
            { class_id: numericSearch },
            { division_id: numericSearch },
            { subject_id: numericSearch },
            { teacher_id: numericSearch }
          );
        }

        where[Op.or] = searchConditions;
      }

      for (const field of ['form_id', 'class_id', 'division_id', 'subject_id', 'teacher_id', 'status']) {
        const value = filters?.[field];
        if (value !== undefined && value !== null && value !== '') where[field] = value;
      }

      const { count, rows } = await Assignment.findAndCountAll({
        where,
        limit: size,
        offset: (page - 1) * size,
        order: [[sortField, sortOrder]],
      });

      const uniqueIds = (field) => [
        ...new Set(
          rows
            .map((row) => row[field])
            .filter((id) => id !== null && id !== undefined)
            .map(String)
        ),
      ];

      const [forms, classes, divisions, teachers, subjects] = await Promise.all([
        uniqueIds('form_id').length
          ? FeedbackForms.findAll({
              where: { id: { [Op.in]: uniqueIds('form_id') } },
              attributes: ['id', 'feedback_name', 'start_at', 'end_at'],
            })
          : [],
        uniqueIds('class_id').length
          ? Class.findAll({ where: { id: { [Op.in]: uniqueIds('class_id') } } })
          : [],
        uniqueIds('division_id').length
          ? Division.findAll({ where: { id: { [Op.in]: uniqueIds('division_id') } } })
          : [],
        uniqueIds('teacher_id').length
          ? Teacher.findAll({
              where: { id: { [Op.in]: uniqueIds('teacher_id') } },
              attributes: ['id', 'firstname', 'father_name', 'surname'],
            })
          : [],
        uniqueIds('subject_id').length
          ? Subject.findAll({
              where: { id: { [Op.in]: uniqueIds('subject_id') } },
              attributes: ['id', 'value'],
            })
          : [],
      ]);

      const makeMap = (items) => new Map(items.map((item) => [String(item.id), item.toJSON()]));
      const formMap = makeMap(forms);
      const classMap = makeMap(classes);
      const divisionMap = makeMap(divisions);
      const teacherMap = makeMap(teachers);
      const subjectMap = makeMap(subjects);

      const data = rows.map((row) => {
        const assignment = row.toJSON();
        const form = formMap.get(String(row.form_id));
        const classData = classMap.get(String(row.class_id));
        const division = divisionMap.get(String(row.division_id));
        const teacher = teacherMap.get(String(row.teacher_id));
        const subject = subjectMap.get(String(row.subject_id));

        return {
          ...assignment,
          feedback_form_name: form?.feedback_name || '-',
          feedback_start_at: form?.start_at || null,
          feedback_end_at: form?.end_at || null,
          class_name: classData?.class_name || '-',
          division_name: division?.division_name || '-',
          teacher_name: staffFullName(teacher) || '-',
          subject_name: subject?.value || '-',
        };
      });

      return res.status(200).json({
        success: true,
        data,
        total: count,
        page,
        size,
        totalPages: Math.ceil(count / size),
      });
    } catch (error) {
      console.error('getQuestionAssignments:', error);
      return res.status(500).json({
        success: false,
        message: error.message || 'Failed to load question assignments.',
      });
    }
  },

  addQuestionAssignment: async (req, res) => {
    try {
      const body = { ...req.body };
      const validatedDivisionIds = collectDivisionIds(body).map((id) =>
        validatePositiveId(id, 'division')
      );

      const { payload } = await validateAssignment({
        ...body,
        division_id: validatedDivisionIds[0] ?? null,
      });

      const divisionsToCreate = validatedDivisionIds.length ? validatedDivisionIds : [null];

      const result = await sequelize.transaction(async (transaction) => {
        const createdRecords = [];
        const respondentStats = { created: 0, existing: 0, eligible: 0 };

        for (const divisionId of divisionsToCreate) {
          const assignmentPayload = {
            ...payload,
            class_id: normalizeNullableId(payload.class_id),
            division_id: normalizeNullableId(divisionId),
            teacher_id: normalizeNullableId(payload.teacher_id),
            subject_id: normalizeNullableId(payload.subject_id),
          };

          const existing = await Assignment.findOne({
            where: {
              form_id: payload.form_id,
              class_id: assignmentPayload.class_id,
              division_id: assignmentPayload.division_id,
              teacher_id: assignmentPayload.teacher_id,
              subject_id: assignmentPayload.subject_id,
            },
            transaction,
            lock: transaction.LOCK.UPDATE,
          });

          if (existing) {
            const error = new Error(
              `An assignment already exists for feedback form ${payload.form_id}, class ${assignmentPayload.class_id ?? '-'}, division ${assignmentPayload.division_id ?? '-'}, teacher ${assignmentPayload.teacher_id ?? '-'}, and subject ${assignmentPayload.subject_id ?? '-'}. Please edit the existing assignment.`
            );
            error.statusCode = 409;
            throw error;
          }

          const created = await Assignment.create(assignmentPayload, { transaction });
          createdRecords.push(created);

          const stats = await syncAssignmentRespondents(created, transaction);
          respondentStats.created += stats.created ?? 0;
          respondentStats.existing += stats.existing ?? 0;
          respondentStats.eligible += stats.eligible ?? 0;
        }

        return { records: createdRecords, respondentStats };
      });

      return res.status(201).json({
        success: true,
        message: `${result.records.length} question assignment(s) created successfully. ${result.respondentStats.created} respondent submission record(s) created.`,
        data: result.records,
        respondent_summary: result.respondentStats,
      });
    } catch (error) {
      console.error('addQuestionAssignment:', error);
      if (error.statusCode === 409) {
        return res.status(409).json({ success: false, message: error.message });
      }
      return handleValidationError(res, error, 'Failed to create question assignments.');
    }
  },

  updateQuestionAssignment: async (req, res) => {
    try {
      const id = validatePositiveId(req.params.id, 'assignment');
      const existing = await Assignment.findByPk(id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Question assignment not found.' });
      }

      const body = { ...req.body };
      const validatedDivisionIds = collectDivisionIds(body).map((divisionId) =>
        validatePositiveId(divisionId, 'division')
      );

      const { payload } = await validateAssignment({
        ...body,
        division_id: validatedDivisionIds[0] ?? null,
      });

      const divisionsToUpdate = validatedDivisionIds.length ? validatedDivisionIds : [null];

      const result = await sequelize.transaction(async (transaction) => {
        const respondentStats = { created: 0, existing: 0, eligible: 0 };
        const records = [];

        for (let index = 0; index < divisionsToUpdate.length; index += 1) {
          const divisionId = divisionsToUpdate[index];
          const assignmentPayload = {
            ...payload,
            class_id: normalizeNullableId(payload.class_id),
            division_id: normalizeNullableId(divisionId),
            teacher_id: normalizeNullableId(payload.teacher_id),
            subject_id: normalizeNullableId(payload.subject_id),
          };

          const duplicate = await Assignment.findOne({
            where: {
              form_id: payload.form_id,
              class_id: assignmentPayload.class_id,
              division_id: assignmentPayload.division_id,
              teacher_id: assignmentPayload.teacher_id,
              subject_id: assignmentPayload.subject_id,
            },
            transaction,
            lock: transaction.LOCK.UPDATE,
          });

          if (duplicate && String(duplicate.id) !== String(existing.id)) {
            const error = new Error(
              `An assignment already exists for feedback form ${payload.form_id}, class ${assignmentPayload.class_id ?? '-'}, division ${assignmentPayload.division_id ?? '-'}, teacher ${assignmentPayload.teacher_id ?? '-'}, and subject ${assignmentPayload.subject_id ?? '-'}.`
            );
            error.statusCode = 409;
            throw error;
          }

          let assignmentRecord;
          if (index === 0) {
            assignmentRecord = await existing.update(assignmentPayload, { transaction });
          } else if (duplicate) {
            assignmentRecord = duplicate;
          } else {
            assignmentRecord = await Assignment.create(assignmentPayload, { transaction });
          }

          records.push(assignmentRecord);
          const stats = await syncAssignmentRespondents(assignmentRecord, transaction);
          respondentStats.created += stats.created ?? 0;
          respondentStats.existing += stats.existing ?? 0;
          respondentStats.eligible += stats.eligible ?? 0;
        }

        return { records, respondentStats };
      });

      return res.json({
        success: true,
        message: `Question assignment updated successfully. ${result.respondentStats.created} new respondent submission record(s) created.`,
        data: result.records,
        respondent_summary: result.respondentStats,
      });
    } catch (error) {
      console.error('updateQuestionAssignment:', error);
      if (error.statusCode === 409) {
        return res.status(409).json({ success: false, message: error.message });
      }
      return handleValidationError(res, error, 'Failed to update question assignment.');
    }
  },

  deleteQuestionAssignment: async (req, res) => {
    try {
      const id = validatePositiveId(req.params.id, 'assignment');
      const existing = await Assignment.findByPk(id);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Question assignment not found.' });
      }

      await existing.destroy();
      return res.json({
        success: true,
        message: 'Question assignment deleted successfully.',
      });
    } catch (error) {
      console.error('deleteQuestionAssignment:', error);
      return res.status(500).json({
        success: false,
        message: error.message || 'Failed to delete question assignment.',
      });
    }
  },

  getFeedbackFormsDropdown: async (req, res) => {
    try {
      const search = String(req.query.search || '').trim();
      const where = {};
      if (search) where[Op.or] = [{ feedback_name: { [Op.like]: `%${search}%` } }];

      const rows = await FeedbackForms.findAll({
        attributes: ['id', 'feedback_name', 'feedback_type', 'status'],
        where,
        order: [
          ['feedback_name', 'ASC'],
          ['id', 'DESC'],
        ],
        limit: 500,
      });

      return res.status(200).json({ success: true, data: rows });
    } catch (error) {
      return handleError(res, error, 'Unable to load feedback forms dropdown.');
    }
  },

  getFeedbackQuestionsDropdown: async (req, res) => {
    try {
      const search = String(req.query.search || '').trim();
      const where = {};
      if (search) where.question_text = { [Op.like]: `%${search}%` };

      if (req.query.category_id !== undefined && String(req.query.category_id).trim() !== '') {
        const categoryId = validateId(req.query.category_id);
        if (!categoryId) {
          return res.status(400).json({ success: false, message: 'Invalid category ID.' });
        }
        where.category_id = categoryId;
      }

      const rows = await FeedbackQuestions.findAll({
        attributes: ['id', 'order_by', 'question_text', 'category_id'],
        where,
        order: [['order_by', 'ASC']],
        limit: 500,
      });

      return res.status(200).json({ success: true, data: rows });
    } catch (error) {
      return handleError(res, error, 'Unable to load feedback questions dropdown.');
    }
  },
};

module.exports = feedbackQuestionAssignmentController;
