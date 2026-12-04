const express = require('express');
const router = express.Router();
const assignPersonalityQuestionToClassController = require('../../controllers/examination/assignPersonalityQuestionToClassController');

router.post('/', assignPersonalityQuestionToClassController.create);
router.put('/', assignPersonalityQuestionToClassController.update);
router.get('/', assignPersonalityQuestionToClassController.getAll);
router.delete('/:id', assignPersonalityQuestionToClassController.delete);

module.exports = router;
