const express = require('express');
const router = express.Router();
const personalityAnswerController = require('../../controllers/examination/personalityAnswerController');

router.post('/', personalityAnswerController.create);
router.get('/', personalityAnswerController.getAll);
router.put('/:id', personalityAnswerController.update);
router.delete('/:id', personalityAnswerController.delete);

module.exports = router;
