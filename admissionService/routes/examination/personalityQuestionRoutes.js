const express = require('express');
const router = express.Router();
const personalityQuestionController = require('../../controllers/examination/personalityQuestionController');

router.post('/', personalityQuestionController.create);
router.get('/', personalityQuestionController.getAll);
router.put('/:id', personalityQuestionController.update);
router.delete('/:id', personalityQuestionController.delete);

module.exports = router;
