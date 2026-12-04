const asyncHandler = require('express-async-handler');
const {
  assign_personality_answer_to_student,
  par_student_personal_information,
} = require('../../models');
const { httpError, toNumberOrNull } = require('./examHelper');

const assignPersonalityAnswerToStudentController = {
  create: asyncHandler(async (req, res) => {
    // TODO: implement create logic later
    res.status(501).json({ success: false, message: 'Create not implemented yet' });
  }),

  getAll: asyncHandler(async (req, res) => {
    // TODO: implement getAll logic later
    res.status(501).json({ success: false, message: 'GetAll not implemented yet' });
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
