const { Op } = require('sequelize');
const {
  feedback_form: FeedbackForms,
  feedback_que_assignment_setting: Assignments,
  feedback_submission: Submissions,
  feedback_answer: Answers,
  feedback_answer_option: AnswerOptions,
  feedback_question: Questions,
  feedback_option: Options,
  feedback_category: FeedbackCategory,
  StaffRegistration: Teacher,
  Subject,
  sequelize,
} = require('../../models');
const {
  TIME_ZONE,
  staffFullName,
  parseNumericQuestionIds,
  getISTDateTime,
  parseFeedbackDateTime,
  toDate,
  formatDatabaseDateTime,
  badRequest,
  sendTeacherError,
  getTeacherId,
} = require('../../utils/feedbackSystemHelper');

function plain(instance) {
  if (!instance) return null;
  return typeof instance.get === 'function' ? instance.get({ plain: true }) : instance;
}

async function getTeacherAssignment(formId, assignmentId, teacherId, transaction) {
  const assignment = await Assignments.findOne({
    where: { id: assignmentId, form_id: formId },
    transaction,
  });

  if (!assignment) throw badRequest('Feedback assignment not found.', 404);

  if (String(assignment.teacher_id ?? '') !== String(teacherId)) {
    throw badRequest('You are not authorized to access this feedback assignment.', 403);
  }

  return assignment;
}

function ensureTeacherForm(form) {
  if (!form) throw badRequest('Feedback form not found.', 404);
  if (String(form.feedback_type || '').toLowerCase() !== 'teacher') {
    throw badRequest('This feedback form is not assigned to teachers.', 403);
  }
  return plain(form);
}

async function loadQuestions(assignment, transaction) {
  const questionIds = parseNumericQuestionIds(assignment.question_ids);
  if (!questionIds.length) return [];

  const questionRows = await Questions.findAll({
    where: { id: { [Op.in]: questionIds } },
    transaction,
  });
  const questionMap = new Map(questionRows.map((item) => [Number(item.id), plain(item)]));

  const orderedQuestions = questionIds
    .map((id) => questionMap.get(id))
    .filter(Boolean)
    .sort((a, b) => Number(a.order_by || 0) - Number(b.order_by || 0) || Number(a.id) - Number(b.id));

  const options = await Options.findAll({
    where: { que_id: { [Op.in]: questionIds } },
    order: [
      ['que_id', 'ASC'],
      ['option_order', 'ASC'],
      ['id', 'ASC'],
    ],
    transaction,
  });

  const optionsByQuestion = new Map();
  for (const item of options) {
    const row = plain(item);
    const qid = Number(row.que_id);
    if (!optionsByQuestion.has(qid)) optionsByQuestion.set(qid, []);
    optionsByQuestion.get(qid).push({
      id: row.id,
      label: row.opt_label || '',
      text: row.opt_text || '',
      order_by: Number(row.option_order ?? row.id ?? 0),
    });
  }

  const categoryIds = [
    ...new Set(orderedQuestions.map((question) => question.category_id).filter((id) => id != null)),
  ];
  const categories = categoryIds.length
    ? await FeedbackCategory.findAll({
        where: { id: { [Op.in]: categoryIds } },
        transaction,
      })
    : [];
  const categoryMap = new Map(categories.map((item) => [String(item.id), item.category_name]));

  return orderedQuestions.map((question, index) => {
    const orderedOptions = (optionsByQuestion.get(Number(question.id)) || []).sort(
      (a, b) => a.order_by - b.order_by || Number(a.id) - Number(b.id)
    );

    return {
      id: Number(question.id),
      category_id: question.category_id ?? null,
      category_name: question.category_id != null ? categoryMap.get(String(question.category_id)) || '' : '',
      question_text: question.question_text || '',
      question_type: question.question_type || 'radio',
      is_compulsory: Boolean(question.is_compulsory),
      min_selections: Number(question.min_selections ?? 0),
      max_selections: Number(question.max_selections ?? 0),
      order_by: question.order_by,
      serial_no: index + 1,
      options: orderedOptions,
    };
  });
}

async function getSubmission({ formId, assignmentId, teacherId, transaction, lock = false }) {
  return Submissions.findOne({
    where: { form_id: formId, setting_id: assignmentId, teacher_id: teacherId },
    transaction,
    ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}),
  });
}

async function getExistingAnswers(submissionId, transaction) {
  const answers = await Answers.findAll({
    where: { submission_id: submissionId },
    transaction,
  });
  const answerIds = answers.map((item) => item.id);
  const selectedOptions = answerIds.length
    ? await AnswerOptions.findAll({
        where: { answer_id: { [Op.in]: answerIds } },
        transaction,
      })
    : [];

  const selectedByAnswer = new Map();
  for (const item of selectedOptions) {
    const key = String(item.answer_id);
    if (!selectedByAnswer.has(key)) selectedByAnswer.set(key, []);
    selectedByAnswer.get(key).push(item.option_id);
  }

  const result = {};
  for (const item of answers) {
    const selected = selectedByAnswer.get(String(item.id)) || [];
    result[String(item.question_id)] = selected.length > 0 ? selected.map(String) : item.answer_text ?? '';
  }
  return result;
}

async function saveAnswers(submission, questions, answersPayload, transaction) {
  if (!answersPayload || typeof answersPayload !== 'object' || Array.isArray(answersPayload)) {
    throw badRequest('Answers must be an object keyed by question ID.');
  }

  const questionMap = new Map(questions.map((question) => [String(question.id), question]));
  const requestedQuestionIds = new Set(Object.keys(answersPayload).map(String));
  const existingAnswers = await Answers.findAll({
    where: { submission_id: submission.id },
    transaction,
  });

  for (const item of existingAnswers) {
    if (requestedQuestionIds.has(String(item.question_id))) continue;
    await item.update({ answer_text: null, question_status: 'pending' }, { transaction });
    await AnswerOptions.destroy({ where: { answer_id: item.id }, transaction });
  }

  for (const [questionId, rawValue] of Object.entries(answersPayload)) {
    const question = questionMap.get(String(questionId));
    if (!question) throw badRequest(`Question ${questionId} is not assigned to this feedback.`);

    const isText = /text|textarea|descriptive|paragraph/i.test(String(question.question_type || ''));
    let values = [];

    if (!isText) {
      if (Array.isArray(rawValue)) {
        values = rawValue
          .filter((value) => value !== null && value !== undefined && String(value).trim() !== '')
          .map(String);
      } else if (rawValue !== null && rawValue !== undefined && String(rawValue).trim() !== '') {
        values = [String(rawValue)];
      }

      values = [...new Set(values)];
      const validOptionIds = new Set((question.options || []).map((option) => String(option.id)));
      for (const value of values) {
        if (!validOptionIds.has(value)) {
          throw badRequest(`Invalid option selected for question ${questionId}.`);
        }
      }

      if (question.max_selections > 0 && values.length > question.max_selections) {
        throw badRequest(`Too many options selected for question ${questionId}.`);
      }
      if (/radio|single/i.test(String(question.question_type || '')) && values.length > 1) {
        throw badRequest(`Only one option can be selected for question ${questionId}.`);
      }
      if (values.length > 0 && values.length < Number(question.min_selections || 0)) {
        throw badRequest(`Select at least ${question.min_selections} option(s) for question ${questionId}.`);
      }
    }

    const answerText = isText ? String(rawValue ?? '') : null;
    const hasAnswer = isText ? answerText.trim() !== '' : values.length > 0;

    const [answer] = await Answers.findOrCreate({
      where: { submission_id: submission.id, question_id: question.id },
      defaults: {
        submission_id: submission.id,
        question_id: question.id,
        answer_text: answerText,
        question_status: hasAnswer ? 'marked' : 'pending',
      },
      transaction,
    });

    await answer.update(
      { answer_text: answerText, question_status: hasAnswer ? 'marked' : 'pending' },
      { transaction }
    );

    await AnswerOptions.destroy({ where: { answer_id: answer.id }, transaction });
    if (!isText && values.length) {
      await AnswerOptions.bulkCreate(
        values.map((optionId) => ({ answer_id: answer.id, option_id: optionId })),
        { transaction }
      );
    }
  }
}

function getDeadline(form, submission) {
  const candidates = [];
  if (form.end_at) candidates.push(toDate(form.end_at));

  const valid = candidates.filter((date) => date instanceof Date && Number.isFinite(date.getTime()));
  if (!valid.length) return null;
  return new Date(Math.min(...valid.map((date) => date.getTime())));
}

function getRemainingSeconds(deadline) {
  if (!deadline) return null;
  return Math.max(0, Math.floor((deadline.getTime() - Date.now()) / 1000));
}

function checkOpenForStart(form) {
  if (String(form.status || '').toLowerCase() !== 'published') {
    throw badRequest('This feedback form is not published.', 403);
  }

  const now = Date.now();
  const startAt = toDate(form.start_at);
  const endAt = toDate(form.end_at);

  if (startAt && now < startAt.getTime()) throw badRequest('Feedback has not started yet.', 403);
  if (endAt && now >= endAt.getTime()) throw badRequest('The feedback deadline has passed.', 403);
}

async function finalizeSubmission(submission, questions, transaction) {
  for (const question of questions) {
    const [answer] = await Answers.findOrCreate({
      where: { submission_id: submission.id, question_id: question.id },
      defaults: {
        submission_id: submission.id,
        question_id: question.id,
        answer_text: null,
        question_status: 'pending',
      },
      transaction,
    });

    const hasText = String(answer.answer_text ?? '').trim().length > 0;
    const selectedOptionCount = await AnswerOptions.count({
      where: { answer_id: answer.id },
      transaction,
    });

    await answer.update(
      { question_status: hasText || selectedOptionCount > 0 ? 'marked' : 'pending' },
      { transaction }
    );
  }

  await submission.update(
    { submission_status: 'submitted', submitted_at: new Date() },
    { transaction }
  );
  return submission;
}

async function buildResponse(form, assignment, submission, transaction) {
  const questions = await loadQuestions(assignment, transaction);
  const savedAnswers = await getExistingAnswers(submission.id, transaction);
  const assignmentData = plain(assignment);
  const formData = plain(form);
  const submissionData = plain(submission);

  let teacherName = '';
  let subjectName = assignmentData.subject_name || '';

  if (assignmentData.teacher_id) {
    const teacher = await Teacher.findByPk(assignmentData.teacher_id, {
      attributes: ['firstname', 'father_name', 'surname'],
      transaction,
    });
    teacherName = staffFullName(teacher);
  }

  if (assignmentData.subject_id) {
    const subject = await Subject.findByPk(assignmentData.subject_id, {
      attributes: ['value'],
      transaction,
    });
    if (subject) subjectName = subject.value || subjectName;
  }

  const deadline = getDeadline(formData, submissionData);
  const remainingSeconds = getRemainingSeconds(deadline);

  return {
    form: {
      id: formData.id,
      feedback_name: formData.feedback_name,
      description: formData.description,
      feedback_type: formData.feedback_type,
      start_at: formatDatabaseDateTime(formData.start_at),
      end_at: formatDatabaseDateTime(formData.end_at),
      status: formData.status,
    },
    assignment: {
      ...assignmentData,
      teacher_name: teacherName,
      subject_name: subjectName,
    },
    teacher_name: teacherName,
    subject_name: subjectName,
    submission: submissionData,
    questions: questions.map((question, index) => {
      const answer = savedAnswers[String(question.id)];
      const attended = Array.isArray(answer) ? answer.length > 0 : String(answer ?? '').trim() !== '';
      return { ...question, serial_no: index + 1, attended };
    }),
    answers: savedAnswers,
    deadline_at: deadline ? deadline.toISOString() : null,
    remaining_seconds: remainingSeconds,
    is_expired: remainingSeconds === 0,
    is_submitted: String(submissionData.submission_status).toLowerCase() === 'submitted',
  };
}

function readIds(req) {
  const formId = Number(req.params.formId);
  const assignmentId = Number(req.params.assignmentId);
  if (!Number.isInteger(formId) || !Number.isInteger(assignmentId)) {
    throw badRequest('Invalid feedback form or assignment ID.');
  }
  return { formId, assignmentId };
}

const teacherFeedbackController = {
  getTeacherFeedbackList: async (req, res) => {
    try {
      const teacherId = await getTeacherId(req);
      if (!teacherId) {
        return res.json({
          success: true,
          data: [],
          total: 0,
          server_time: getISTDateTime(),
          timezone: TIME_ZONE,
          utc_offset: '+05:30',
        });
      }

      const assignments = await Assignments.findAll({
        where: { teacher_id: teacherId },
        raw: true,
      });

      if (!assignments.length) {
        return res.json({
          success: true,
          data: [],
          total: 0,
          server_time: getISTDateTime(),
          timezone: TIME_ZONE,
          utc_offset: '+05:30',
        });
      }

      const formIds = [
        ...new Set(assignments.map((item) => Number(item.form_id)).filter((id) => Number.isInteger(id) && id > 0)),
      ];

      if (!formIds.length) {
        return res.json({ success: true, data: [], total: 0 });
      }

      const forms = await FeedbackForms.findAll({
        where: { id: { [Op.in]: formIds }, feedback_type: 'Teacher', status: 'published' },
        raw: true,
      });
      const formMap = new Map(forms.map((form) => [String(form.id), form]));
      const validAssignments = assignments.filter((assignment) => formMap.has(String(assignment.form_id)));
      const validAssignmentIds = validAssignments.map((item) => Number(item.id));
      const validFormIds = [...new Set(validAssignments.map((item) => Number(item.form_id)))];

      let submittedSet = new Set();
      if (validAssignmentIds.length && validFormIds.length) {
        const submittedRows = await Submissions.findAll({
          attributes: ['form_id', 'setting_id'],
          where: {
            teacher_id: teacherId,
            form_id: { [Op.in]: validFormIds },
            setting_id: { [Op.in]: validAssignmentIds },
            submission_status: 'submitted',
          },
          raw: true,
        });
        submittedSet = new Set(submittedRows.map((item) => `${item.form_id}_${item.setting_id}`));
      }

      const subjectIds = [
        ...new Set(validAssignments.map((item) => item.subject_id).filter((id) => id != null).map(String)),
      ];
      const subjects = subjectIds.length
        ? await Subject.findAll({ where: { id: { [Op.in]: subjectIds } }, raw: true })
        : [];
      const subjectMap = new Map(subjects.map((subject) => [String(subject.id), subject.value || '']));

      const teacher = await Teacher.findByPk(teacherId, {
        attributes: ['id', 'firstname', 'father_name', 'surname'],
        raw: true,
      });
      const teacherName = staffFullName(teacher);
      const now = Date.now();

      const data = validAssignments
        .map((assignment) => {
          const form = formMap.get(String(assignment.form_id));
          if (!form) return null;

          const startTimestamp = parseFeedbackDateTime(form.start_at);
          const endTimestamp = parseFeedbackDateTime(form.end_at);
          let status = 'unavailable';

          if (Number.isFinite(startTimestamp) && Number.isFinite(endTimestamp) && endTimestamp > startTimestamp) {
            if (now < startTimestamp) status = 'upcoming';
            else if (now <= endTimestamp) status = 'live';
            else status = 'expired';
          }

          const submitted = submittedSet.has(`${assignment.form_id}_${assignment.id}`);
          return {
            assignment_id: assignment.id,
            form_id: form.id,
            feedback_name: form.feedback_name || 'Feedback Form',
            description: form.description || '',
            feedback_type: form.feedback_type,
            subject_id: assignment.subject_id,
            subject_name: subjectMap.get(String(assignment.subject_id)) || '',
            teacher_id: assignment.teacher_id,
            teacher_name: teacherName,
            class_id: assignment.class_id,
            division_id: assignment.division_id,
            question_ids: assignment.question_ids,
            start_at: formatDatabaseDateTime(form.start_at),
            end_at: formatDatabaseDateTime(form.end_at),
            status,
            submitted,
            can_start: status === 'live' && !submitted,
          };
        })
        .filter(Boolean)
        .sort((a, b) => {
          const order = { live: 1, upcoming: 2, completed: 3, expired: 4, unavailable: 5 };
          const statusA = a.submitted ? 'completed' : a.status;
          const statusB = b.submitted ? 'completed' : b.status;
          return (order[statusA] ?? 5) - (order[statusB] ?? 5) || parseFeedbackDateTime(a.start_at) - parseFeedbackDateTime(b.start_at);
        });

      return res.json({
        success: true,
        data,
        total: data.length,
        server_time: getISTDateTime(),
        server_time_iso: new Date().toISOString(),
        timezone: TIME_ZONE,
        utc_offset: '+05:30',
      });
    } catch (error) {
      return sendTeacherError(res, error);
    }
  },

  getTeacherFeedbackAttempt: async (req, res) => {
    try {
      const teacherId = await getTeacherId(req);
      const { formId, assignmentId } = readIds(req);
      const form = await FeedbackForms.findByPk(formId);
      ensureTeacherForm(form);
      const assignment = await getTeacherAssignment(formId, assignmentId, teacherId);

      let submission = await getSubmission({ formId, assignmentId, teacherId });
      if (!submission) throw badRequest('Start the feedback attempt first.', 404);

      let data = await buildResponse(form, assignment, submission);

      if (!data.is_submitted && data.is_expired) {
        const transaction = await sequelize.transaction();
        try {
          const lockedSubmission = await getSubmission({
            formId,
            assignmentId,
            teacherId,
            transaction,
            lock: true,
          });

          if (lockedSubmission && String(lockedSubmission.submission_status).toLowerCase() !== 'submitted') {
            const questions = await loadQuestions(assignment, transaction);
            await finalizeSubmission(lockedSubmission, questions, transaction);
          }

          await transaction.commit();
        } catch (error) {
          if (!transaction.finished) await transaction.rollback();
          throw error;
        }

        submission = await getSubmission({ formId, assignmentId, teacherId });
        data = await buildResponse(form, assignment, submission);
        return res.json({
          success: true,
          message: 'Feedback deadline expired. Attempt finalized.',
          data,
        });
      }

      return res.json({ success: true, data });
    } catch (error) {
      return sendTeacherError(res, error);
    }
  },

  startTeacherFeedbackAttempt: async (req, res) => {
    let transaction;
    try {
      const teacherId = await getTeacherId(req);
      const { formId, assignmentId } = readIds(req);
      transaction = await sequelize.transaction();

      const form = await FeedbackForms.findByPk(formId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      ensureTeacherForm(form);
      checkOpenForStart(plain(form));

      const assignment = await getTeacherAssignment(formId, assignmentId, teacherId, transaction);
      let submission = await getSubmission({
        formId,
        assignmentId,
        teacherId,
        transaction,
        lock: true,
      });

      if (submission && String(submission.submission_status).toLowerCase() === 'submitted') {
        throw badRequest('This feedback has already been submitted.', 409);
      }

      if (!submission) {
        submission = await Submissions.create(
          {
            form_id: formId,
            setting_id: assignmentId,
            teacher_id: teacherId,
            student_id: null,
            submission_status: 'in_progress',
            started_at: new Date(),
          },
          { transaction }
        );
      } else {
        await submission.update({ started_at: new Date() }, { transaction });
      }

      const deadline = getDeadline(plain(form), plain(submission));
      if (deadline && Date.now() >= deadline.getTime()) {
        const questions = await loadQuestions(assignment, transaction);
        await finalizeSubmission(submission, questions, transaction);
        await transaction.commit();
        transaction = null;
        return res.status(200).json({
          success: true,
          message: 'Deadline has passed. Feedback was finalized.',
          data: await buildResponse(form, assignment, submission),
        });
      }

      const data = await buildResponse(form, assignment, submission, transaction);
      await transaction.commit();
      transaction = null;
      return res.json({
        success: true,
        message: 'Feedback attempt started.',
        data,
      });
    } catch (error) {
      if (transaction && !transaction.finished) await transaction.rollback();
      return sendTeacherError(res, error);
    }
  },

  saveTeacherFeedbackDraft: async (req, res) => {
    let transaction;
    try {
      const teacherId = await getTeacherId(req);
      const { formId, assignmentId } = readIds(req);
      transaction = await sequelize.transaction();

      const form = await FeedbackForms.findByPk(formId, { transaction });
      ensureTeacherForm(form);
      const assignment = await getTeacherAssignment(formId, assignmentId, teacherId, transaction);
      const submission = await getSubmission({
        formId,
        assignmentId,
        teacherId,
        transaction,
        lock: true,
      });

      if (!submission) throw badRequest('Start the feedback attempt first.', 404);
      if (String(submission.submission_status).toLowerCase() === 'submitted') {
        throw badRequest('Submitted feedback cannot be changed.', 409);
      }

      const questions = await loadQuestions(assignment, transaction);
      const deadline = getDeadline(plain(form), plain(submission));

      if (deadline && Date.now() >= deadline.getTime()) {
        await finalizeSubmission(submission, questions, transaction);
        await transaction.commit();
        transaction = null;
        return res.status(200).json({
          success: true,
          auto_submitted: true,
          message: 'Time expired. Feedback has been finalized.',
        });
      }

      await saveAnswers(submission, questions, req.body?.answers || {}, transaction);
      await transaction.commit();
      transaction = null;
      return res.json({
        success: true,
        message: 'Feedback answers saved.',
        saved_at: new Date().toISOString(),
      });
    } catch (error) {
      if (transaction && !transaction.finished) await transaction.rollback();
      return sendTeacherError(res, error);
    }
  },

  submitTeacherFeedback: async (req, res, autoSubmit = false) => {
    let transaction;
    try {
      const teacherId = await getTeacherId(req);
      const { formId, assignmentId } = readIds(req);
      transaction = await sequelize.transaction();

      const form = await FeedbackForms.findByPk(formId, { transaction });
      ensureTeacherForm(form);
      const assignment = await getTeacherAssignment(formId, assignmentId, teacherId, transaction);
      const submission = await getSubmission({
        formId,
        assignmentId,
        teacherId,
        transaction,
        lock: true,
      });

      if (!submission) throw badRequest('Feedback attempt not found.', 404);

      if (String(submission.submission_status).toLowerCase() === 'submitted') {
        await transaction.commit();
        transaction = null;
        return res.json({
          success: true,
          message: 'Feedback has already been submitted.',
          already_submitted: true,
        });
      }

      const questions = await loadQuestions(assignment, transaction);
      const deadline = getDeadline(plain(form), plain(submission));
      const expired = deadline && Date.now() >= deadline.getTime();
      const finalAutoSubmit = autoSubmit || Boolean(expired);

      if (req.body?.answers) {
        await saveAnswers(submission, questions, req.body.answers, transaction);
      }

      if (!finalAutoSubmit) {
        const savedAnswers = await getExistingAnswers(submission.id, transaction);
        const missing = questions.filter((question) => {
          if (!question.is_compulsory) return false;
          const answer = savedAnswers[String(question.id)];
          return Array.isArray(answer) ? answer.length === 0 : String(answer ?? '').trim() === '';
        });

        if (missing.length) {
          throw badRequest('Please answer all compulsory questions before submitting.', 422);
        }
      }

      await finalizeSubmission(submission, questions, transaction);
      await transaction.commit();
      transaction = null;

      return res.json({
        success: true,
        auto_submitted: finalAutoSubmit,
        message: finalAutoSubmit
          ? 'Time expired. Feedback automatically submitted.'
          : 'Feedback submitted successfully.',
        submitted_at: new Date().toISOString(),
      });
    } catch (error) {
      if (transaction && !transaction.finished) await transaction.rollback();
      return sendTeacherError(res, error);
    }
  },

  manuallySubmitTeacherFeedback(req, res) {
    return teacherFeedbackController.submitTeacherFeedback(req, res, false);
  },

  autoSubmitTeacherFeedback(req, res) {
    return teacherFeedbackController.submitTeacherFeedback(req, res, true);
  },

  getTeacherFeedbackStatus: async (req, res) => {
    try {
      const teacherId = await getTeacherId(req);
      const { formId, assignmentId } = readIds(req);
      const form = await FeedbackForms.findByPk(formId);
      ensureTeacherForm(form);
      await getTeacherAssignment(formId, assignmentId, teacherId);

      const submission = await getSubmission({ formId, assignmentId, teacherId });
      if (!submission) {
        return res.json({
          success: true,
          started: false,
          submitted: false,
          remaining_seconds: null,
        });
      }

      const deadline = getDeadline(plain(form), plain(submission));
      const remainingSeconds = getRemainingSeconds(deadline);
      const submitted = String(submission.submission_status).toLowerCase() === 'submitted';

      return res.json({
        success: true,
        started: true,
        submitted,
        submission_id: submission.id,
        started_at: submission.started_at,
        submitted_at: submission.submitted_at ?? null,
        deadline_at: deadline ? deadline.toISOString() : null,
        remaining_seconds: remainingSeconds,
        is_expired: remainingSeconds === 0,
      });
    } catch (error) {
      return sendTeacherError(res, error);
    }
  },
};

module.exports = teacherFeedbackController;
