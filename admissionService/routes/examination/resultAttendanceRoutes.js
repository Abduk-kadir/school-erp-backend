const express = require('express');
const router = express.Router();
const resultAttendanceController = require('../../controllers/examination/resultAttendanceController');
const upload=require('../../middlewares/importexcelMiddleware')

router.post('/', upload.single('file'), resultAttendanceController.create);
router.get('/', resultAttendanceController.getAll);

module.exports = router;
