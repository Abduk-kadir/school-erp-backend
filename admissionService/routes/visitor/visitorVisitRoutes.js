const express = require('express');
const router = express.Router();
const visitorVisitController = require('../../controllers/visitor/visitorVisitController');

router.get('/admin/visitor-visits/visitors', visitorVisitController.getVisitorsForDropDown);
router.post('/admin/visitor-visits', visitorVisitController.createVisitorVisit);
router.get('/admin/visitor-visits/report', visitorVisitController.getVisitorVisitsReport);
router.get('/admin/visitor-visits/export-excel', visitorVisitController.exportVisitorVisitsExcel);
router.get('/admin/visitor-visits/report/pdf', visitorVisitController.downloadVisitorVisitsReportPDF);
router.get('/admin/visitor-visits/:id/print', visitorVisitController.printVisitorVisit);
router.patch('/admin/visitor-visits/:id/mark-out', visitorVisitController.markVisitorOut);
router.get('/admin/visitor-visits/:id', visitorVisitController.getVisitorVisitDetails);

module.exports = router;
