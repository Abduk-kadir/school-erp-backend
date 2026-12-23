const express = require('express');
const router = express.Router();
const resultMarkEntryListController = require('../../controllers/examination/resultMarkEntryListController');
const  upload  = require('../../middlewares/importexcelMiddleware');
router.post('/', resultMarkEntryListController.create);
router.get('/', resultMarkEntryListController.getAll);
router.get('/:id/students', resultMarkEntryListController.getallstudentbyresultmarkentrylist);
router.get('/:id/co-scholastic-students', resultMarkEntryListController.getallco_scholasticstudentbyresultmarkentrylist);
router.post('/import-marks', upload.single('file'),resultMarkEntryListController.importMarks);

router.post('/generate-result', resultMarkEntryListController.generateresult);
router.post('/generate-result-pdf', resultMarkEntryListController.generateResultPdf);
router.post('/gradewise-result-pdf', resultMarkEntryListController.gradewiseResultPdf);
router.post(
  '/formative-summative-total-grade-result-pdf',
  resultMarkEntryListController.generateFormativeSummativeTotalGradeResultPdf
);
router.post('/total-mark-and-gradewise-report', resultMarkEntryListController.totalMarkAndGradewiseReport);
router.post(
  '/formative-summative-total-and-gradewise-report',
  resultMarkEntryListController.formativeSummativeTotalAndGradewiseReport
);
router.post('/legal-paper-sized-report', resultMarkEntryListController.legalpapersizedReport);
router.post(
  '/marks-institute-legal-paper-sized-report',
  resultMarkEntryListController.marksinstituelegalpapersizedreport
);
router.post('/subject-wise-topper-report', resultMarkEntryListController.subjectWiseTopperReport);

module.exports = router;
