const express = require('express');
const router = express.Router();
const lectureController = require('../../controllers/syllabus/lectureController');

router.get('/admin/get-syllabus-tracking-report', lectureController.getSyllabusTrackingReport);
router.get('/admin/get-syllabus-summary-report', lectureController.getSyllabusSummaryReport);
router.post('/admin/add-syllabus/', lectureController.addSyllabus);
router.post('/admin/add-syllabus', lectureController.addSyllabus);

module.exports = router;
