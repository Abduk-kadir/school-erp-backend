const express = require('express');
const router = express.Router();
const workingDayAssignmentController = require('../../controllers/examination/workingDayAssignmentController');

router.post('/', workingDayAssignmentController.create);
router.put('/', workingDayAssignmentController.update);
router.get('/', workingDayAssignmentController.getAll);

module.exports = router;
