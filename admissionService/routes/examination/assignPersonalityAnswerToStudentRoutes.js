const express = require('express');
const router = express.Router();
const assignPersonalityAnswerToStudentController = require('../../controllers/examination/assignPersonalityAnswerToStudentController');

router.post('/', assignPersonalityAnswerToStudentController.create);
router.get(
  '/one-student',
  assignPersonalityAnswerToStudentController.getOneStudentForPersonalityAnswer
);
router.get('/', assignPersonalityAnswerToStudentController.getAll);

module.exports = router;
