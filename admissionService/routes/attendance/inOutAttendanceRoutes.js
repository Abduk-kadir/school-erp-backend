const express = require('express');
const router = express.Router();

const inOutAttendanceController = require('../../controllers/attendance/inOutAttendanceController');

router.post('/', inOutAttendanceController.create);
router.get('/students', inOutAttendanceController.getAllStudentAttendance);
router.get('/reports/detail', inOutAttendanceController.getDetailReport);
router.get('/reports/detail/pdf', inOutAttendanceController.detailReportPdf);
router.get('/reports/detail/excel', inOutAttendanceController.detailReportExcel);
router.get('/reports/summary', inOutAttendanceController.getSummaryReport);
router.get('/reports/summary/pdf', inOutAttendanceController.summaryReportPdf);
router.get('/reports/summary/excel', inOutAttendanceController.summaryReportExcel);
router.get('/reports/monthly', inOutAttendanceController.getMonthlyReport);
router.get('/reports/monthly/pdf', inOutAttendanceController.monthlyReportPdf);
router.get('/reports/monthly/excel', inOutAttendanceController.monthlyReportExcel);
router.get('/reports/yearly', inOutAttendanceController.getYearlyReport);
router.get('/:reg_no/month/:month', inOutAttendanceController.getattendancebyRegAndMonth);
router.get('/:reg_no/:date', inOutAttendanceController.getattendancebyRegAndDate);

module.exports = router;
