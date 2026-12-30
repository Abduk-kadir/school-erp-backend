const PDFDocument = require('pdfkit');
const { Op } = require('sequelize');
const {
  feedback_form: FeedbackForms,
  feedback_que_assignment_setting: Assignments,
  feedback_submission: Submissions,
  feedback_answer: Answers,
  feedback_answer_option: AnswerOptions,
  feedback_question: Questions,
  feedback_option: Options,
  class_master: Class,
  division_master: Division,
  Subject,
  StaffRegistration: Teacher,
  par_student_personal_information: Student,
} = require('../../models');
const {
  staffFullName,
  parseNumericQuestionIds,
  getSchoolDetails,
  getAcademicYearName,
} = require('../../utils/feedbackSystemHelper');

const PAGE_MARGIN = 28;
const GRAPH_COLORS = ['#4F81BD', '#C0504D', '#9BBB59', '#8064A2', '#4BACC6', '#F79646', '#2C4D75', '#772C2A'];

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function validateReportQuery(req, res) {
  const { form_id, format = 'pdf' } = req.query;

  if (!form_id) {
    fail(res, 400, 'form_id is required.');
    return null;
  }

  if (!Number.isSafeInteger(Number(form_id)) || Number(form_id) <= 0) {
    fail(res, 400, 'Invalid form_id.');
    return null;
  }

  if (String(format).toLowerCase() !== 'pdf') {
    fail(res, 400, 'Only PDF format is supported.');
    return null;
  }

  return {
    formId: Number(form_id),
    classId: req.query.class_id || null,
    divisionId: req.query.division_id || null,
    teacherId: req.query.teacher_id || null,
    subjectId: req.query.subject_id || null,
  };
}

async function getReportData(filters) {
  const form = await FeedbackForms.findByPk(filters.formId, { raw: true });
  if (!form) {
    const error = new Error('Feedback form not found.');
    error.status = 404;
    throw error;
  }

  const isTeacherForm = String(form.feedback_type || '').trim().toLowerCase() === 'teacher';
  if (!isTeacherForm && (!filters.classId || !filters.divisionId)) {
    const error = new Error(
      'form_id, class_id and division_id are required for Student and Parent feedback forms.'
    );
    error.status = 400;
    throw error;
  }

  const where = { form_id: filters.formId };
  if (filters.classId) where.class_id = filters.classId;
  if (filters.divisionId) where.division_id = filters.divisionId;
  if (filters.teacherId) where.teacher_id = filters.teacherId;
  if (filters.subjectId) where.subject_id = filters.subjectId;

  const assignments = await Assignments.findAll({ where, raw: true });
  if (!assignments.length) {
    const error = new Error('No feedback assignments match the selected filters.');
    error.status = 404;
    throw error;
  }

  const assignmentIds = assignments.map((assignment) => assignment.id);
  const uniqueQuestionIds = [...new Set(assignments.flatMap((assignment) => parseNumericQuestionIds(assignment.question_ids)))];

  const classNames = new Set();
  const divisionNames = new Set();
  const teacherNames = new Set();
  const subjectNames = new Set();

  for (const assignment of assignments) {
    if (assignment.class_id != null) {
      const row = await Class.findByPk(assignment.class_id, { attributes: ['class_name'], raw: true });
      classNames.add(row?.class_name || '-');
    }
    if (assignment.division_id != null) {
      const row = await Division.findByPk(assignment.division_id, { attributes: ['division_name'], raw: true });
      divisionNames.add(row?.division_name || '-');
    }
    if (assignment.teacher_id != null) {
      const teacher = await Teacher.findByPk(assignment.teacher_id, {
        attributes: ['firstname', 'father_name', 'surname'],
        raw: true,
      });
      teacherNames.add(staffFullName(teacher) || '-');
    }
    if (assignment.subject_id != null) {
      const row = await Subject.findByPk(assignment.subject_id, { attributes: ['value'], raw: true });
      subjectNames.add(row?.value || '-');
    }
  }

  const joinedNames = (values) => {
    const names = [...values].filter((value) => value && value !== '-');
    if (!names.length) return '-';
    if (names.length === 1) return names[0];
    return 'Multiple';
  };

  const assignmentDetails = {
    className: joinedNames(classNames),
    divisionName: joinedNames(divisionNames),
    teacherName: joinedNames(teacherNames),
    subjectName: joinedNames(subjectNames),
  };

  if (!uniqueQuestionIds.length) {
    return {
      form,
      assignment: assignments[0],
      assignments,
      assignmentIds,
      assignmentDetails,
      totalResponded: 0,
      questions: [],
    };
  }

  const submitted = await Submissions.findAll({
    where: { form_id: filters.formId, setting_id: { [Op.in]: assignmentIds } },
    attributes: ['id'],
    raw: true,
  });
  const submissionIds = [...new Set(submitted.map((item) => item.id))];

  const questionRecords = await Questions.findAll({
    where: { id: { [Op.in]: uniqueQuestionIds } },
    raw: true,
  });
  const questionMap = new Map(questionRecords.map((question) => [String(question.id), question]));
  const orderedQuestions = uniqueQuestionIds.map((id) => questionMap.get(String(id))).filter(Boolean);

  const options = orderedQuestions.length
    ? await Options.findAll({
        where: { que_id: { [Op.in]: orderedQuestions.map((question) => question.id) }, is_active: 1 },
        raw: true,
      })
    : [];

  const answers = submissionIds.length
    ? await Answers.findAll({
        where: {
          submission_id: { [Op.in]: submissionIds },
          question_id: { [Op.in]: orderedQuestions.map((question) => question.id) },
        },
        raw: true,
      })
    : [];

  const answerIds = [...new Set(answers.map((answer) => answer.id))];
  const answerOptionRows = answerIds.length
    ? await AnswerOptions.findAll({ where: { answer_id: { [Op.in]: answerIds } }, raw: true })
    : [];

  const answerQuestionMap = new Map(answers.map((answer) => [String(answer.id), String(answer.question_id)]));
  const optionAnswerSets = new Map();
  for (const link of answerOptionRows) {
    const questionId = answerQuestionMap.get(String(link.answer_id));
    if (!questionId) continue;
    const key = `${questionId}_${link.option_id}`;
    if (!optionAnswerSets.has(key)) optionAnswerSets.set(key, new Set());
    optionAnswerSets.get(key).add(String(link.answer_id));
  }

  const questionTypeMap = new Map(orderedQuestions.map((question) => [String(question.id), String(question.question_type || '')]));
  const textAnswerCounts = new Map();
  for (const answer of answers) {
    const questionId = String(answer.question_id);
    if (!/text|textarea|descriptive|paragraph/i.test(questionTypeMap.get(questionId) || '')) continue;
    if (String(answer.answer_text ?? '').trim()) {
      textAnswerCounts.set(questionId, (textAnswerCounts.get(questionId) || 0) + 1);
    }
  }

  const questions = orderedQuestions
    .map((question) => {
      const questionId = String(question.id);
      const questionOptions = options
        .filter((option) => String(option.que_id) === questionId)
        .sort((a, b) => Number(a.option_order) - Number(b.option_order) || Number(a.id) - Number(b.id))
        .map((option) => ({
          id: String(option.id),
          label: option.opt_label || '',
          text: option.opt_text || '',
          count: optionAnswerSets.get(`${questionId}_${option.id}`)?.size || 0,
        }));

      return {
        id: question.id,
        question: question.question_text,
        type: question.question_type,
        order_by: question.order_by,
        options: questionOptions,
        textCount: textAnswerCounts.get(questionId) || 0,
      };
    })
    .sort((a, b) => Number(a.order_by || 0) - Number(b.order_by || 0) || Number(a.id) - Number(b.id));

  return {
    form,
    assignment: assignments[0],
    assignments,
    assignmentIds,
    assignmentDetails,
    totalResponded: submissionIds.length,
    questions,
    submissionIds,
  };
}

function drawHeader(doc, report, school, academicYearName, title) {
  const width = doc.page.width - PAGE_MARGIN * 2;
  const schoolName = school?.school_name || school?.name || process.env.SCHOOL_NAME || 'School Name';
  const schoolAddress = school?.address || process.env.SCHOOL_ADDRESS || '';

  doc.font('Helvetica-Bold').fontSize(14).fillColor('#17365D').text(schoolName, PAGE_MARGIN, 28, {
    width,
    align: 'center',
  });
  if (schoolAddress) {
    doc.font('Helvetica').fontSize(8).fillColor('#333333').text(schoolAddress, PAGE_MARGIN, doc.y + 2, {
      width,
      align: 'center',
    });
  }

  doc.moveDown(0.6);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#17365D').text(title, { align: 'center' });
  doc.moveDown(0.4);
  doc.font('Helvetica').fontSize(9).fillColor('#222222');
  doc.text(`Academic Year: ${academicYearName}`);
  doc.text(`Feedback: ${report.form.feedback_name || '-'}`);
  doc.text(`Type: ${report.form.feedback_type || '-'}`);
  doc.text(`Class: ${report.assignmentDetails.className}    Division: ${report.assignmentDetails.divisionName}`);
  doc.text(`Teacher: ${report.assignmentDetails.teacherName}    Subject: ${report.assignmentDetails.subjectName}`);
  doc.text(`Respondents: ${report.totalResponded}`);
  doc.moveDown(0.6);
}

function ensureSpace(doc, height) {
  if (doc.y + height > doc.page.height - 36) doc.addPage();
}

function pipePdf(res, doc, filename, cacheControl = 'no-store') {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', cacheControl);
  doc.pipe(res);
}

function drawPie(doc, cx, cy, radius, slices) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (!total) {
    doc.circle(cx, cy, radius).strokeColor('#CCCCCC').stroke();
    return;
  }

  let start = -Math.PI / 2;
  slices.forEach((slice, index) => {
    const angle = (slice.value / total) * Math.PI * 2;
    const end = start + angle;
    doc.save();
    doc.moveTo(cx, cy);
    doc.arc(cx, cy, radius, start, end);
    doc.closePath();
    doc.fill(GRAPH_COLORS[index % GRAPH_COLORS.length]);
    doc.restore();
    start = end;
  });
}

const feedbackReportController = {
  downloadFeedbackReportPDF: async (req, res) => {
    try {
      const filters = validateReportQuery(req, res);
      if (!filters) return undefined;

      const report = await getReportData(filters);
      const school = await getSchoolDetails();
      const doc = new PDFDocument({ size: 'A4', margin: PAGE_MARGIN, bufferPages: true });
      pipePdf(res, doc, `feedback-report-${filters.formId}.pdf`);
      drawHeader(doc, report, school, getAcademicYearName(), 'Feedback Report');

      report.questions.forEach((question, index) => {
        ensureSpace(doc, 70);
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#17365D').text(`${index + 1}. ${question.question}`);
        doc.font('Helvetica').fontSize(9).fillColor('#222222');

        if (/text/i.test(question.type)) {
          doc.text(`Text responses: ${question.textCount}`);
        } else {
          question.options.forEach((option) => {
            const percent = report.totalResponded
              ? ((option.count / report.totalResponded) * 100).toFixed(1)
              : '0.0';
            doc.text(`${option.label ? `${option.label}. ` : ''}${option.text}: ${option.count} (${percent}%)`);
          });
        }
        doc.moveDown(0.4);
      });

      doc.end();
      return undefined;
    } catch (error) {
      if (!res.headersSent) {
        return res.status(error.status || 500).json({
          success: false,
          message: error.message || 'Unable to download feedback report.',
        });
      }
      return undefined;
    }
  },

  downloadStudentFeedbackReport: async (req, res) => {
    try {
      const filters = validateReportQuery(req, res);
      if (!filters) return undefined;

      const report = await getReportData(filters);
      const submissions = await Submissions.findAll({
        where: { form_id: filters.formId, setting_id: { [Op.in]: report.assignmentIds } },
        order: [['id', 'ASC']],
        raw: true,
      });

      if (!submissions.length) {
        return fail(res, 404, 'No student feedback submissions found for the selected filters.');
      }

      const submissionIds = submissions.map((item) => item.id);
      const answers = report.questions.length
        ? await Answers.findAll({
            where: {
              submission_id: { [Op.in]: submissionIds },
              question_id: { [Op.in]: report.questions.map((question) => question.id) },
            },
            raw: true,
          })
        : [];
      const answerIds = answers.map((answer) => answer.id);
      const selectedRows = answerIds.length
        ? await AnswerOptions.findAll({ where: { answer_id: { [Op.in]: answerIds } }, raw: true })
        : [];

      const answerById = new Map(answers.map((answer) => [String(answer.id), answer]));
      const selectedOptions = new Map();
      const textAnswers = new Map();

      for (const row of selectedRows) {
        const answer = answerById.get(String(row.answer_id));
        if (!answer) continue;
        const key = `${answer.submission_id}_${answer.question_id}`;
        if (!selectedOptions.has(key)) selectedOptions.set(key, new Set());
        selectedOptions.get(key).add(String(row.option_id));
      }

      for (const answer of answers) {
        const value = String(answer.answer_text ?? '').trim();
        if (value) textAnswers.set(`${answer.submission_id}_${answer.question_id}`, value);
      }

      const studentIds = [...new Set(submissions.map((item) => item.student_id).filter(Boolean))];
      const students = studentIds.length
        ? await Student.findAll({
            where: { id: { [Op.in]: studentIds } },
            attributes: ['id', 'first_name', 'last_name', 'reg_no'],
            raw: true,
          })
        : [];
      const studentMap = new Map(students.map((student) => [String(student.id), student]));
      const school = await getSchoolDetails();

      const doc = new PDFDocument({ size: 'A4', margin: PAGE_MARGIN, bufferPages: true, autoFirstPage: false });
      pipePdf(res, doc, `student-feedback-${filters.formId}.pdf`);

      submissions.forEach((submission) => {
        doc.addPage();
        const student = studentMap.get(String(submission.student_id));
        const respondent = student
          ? `${[student.first_name, student.last_name].filter(Boolean).join(' ')} (${student.reg_no || student.id})`
          : `Teacher #${submission.teacher_id || '-'}`;

        drawHeader(doc, report, school, getAcademicYearName(), 'Student Feedback Report');
        doc.font('Helvetica-Bold').fontSize(10).text(`Respondent: ${respondent}`);
        doc.font('Helvetica').fontSize(9).text(`Status: ${submission.submission_status}`);
        doc.moveDown(0.4);

        report.questions.forEach((question, index) => {
          ensureSpace(doc, 50);
          doc.font('Helvetica-Bold').fontSize(10).fillColor('#17365D').text(`${index + 1}. ${question.question}`);
          doc.font('Helvetica').fontSize(9).fillColor('#222222');
          const key = `${submission.id}_${question.id}`;
          if (/text/i.test(question.type)) {
            doc.text(textAnswers.get(key) || '-');
          } else {
            const selected = selectedOptions.get(key) || new Set();
            question.options.forEach((option) => {
              const mark = selected.has(String(option.id)) ? '[x]' : '[ ]';
              doc.text(`${mark} ${option.label ? `${option.label}. ` : ''}${option.text}`);
            });
          }
          doc.moveDown(0.3);
        });
      });

      doc.end();
      return undefined;
    } catch (error) {
      if (!res.headersSent) {
        return res.status(error.status || 500).json({
          success: false,
          message: error.message || 'Unable to download student feedback report.',
        });
      }
      return undefined;
    }
  },

  downloadGraphicalFeedbackReport: async (req, res) => {
    try {
      const filters = validateReportQuery(req, res);
      if (!filters) return undefined;

      const report = await getReportData(filters);
      const school = await getSchoolDetails();
      const doc = new PDFDocument({ size: 'A4', margin: PAGE_MARGIN, bufferPages: true });
      pipePdf(res, doc, `graphical-feedback-report-${filters.formId}.pdf`, 'no-store, no-cache, must-revalidate');
      drawHeader(doc, report, school, getAcademicYearName(), 'Graphical Feedback Report');

      report.questions.forEach((question, index) => {
        ensureSpace(doc, 170);
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#17365D').text(`${index + 1}. ${question.question}`);
        doc.moveDown(0.3);

        if (/text/i.test(question.type)) {
          doc.font('Helvetica').fontSize(9).fillColor('#222222').text(`Text responses: ${question.textCount}`);
          doc.moveDown(0.6);
          return;
        }

        const chartTop = doc.y;
        drawPie(
          doc,
          PAGE_MARGIN + 70,
          chartTop + 60,
          48,
          question.options.map((option) => ({ value: option.count }))
        );

        let legendY = chartTop;
        question.options.forEach((option, optionIndex) => {
          doc.rect(PAGE_MARGIN + 150, legendY, 8, 8).fill(GRAPH_COLORS[optionIndex % GRAPH_COLORS.length]);
          doc.fillColor('#222222').font('Helvetica').fontSize(8).text(
            `${option.label ? `${option.label}. ` : ''}${option.text} (${option.count})`,
            PAGE_MARGIN + 164,
            legendY - 1,
            { width: 340 }
          );
          legendY += 14;
        });

        doc.y = Math.max(chartTop + 130, legendY + 8);
      });

      doc.end();
      return undefined;
    } catch (error) {
      if (!res.headersSent) {
        return res.status(error.status || 500).json({
          success: false,
          message: error.message || 'Unable to download graphical feedback report.',
        });
      }
      return undefined;
    }
  },
};

module.exports = feedbackReportController;
