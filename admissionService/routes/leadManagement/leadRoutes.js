const express = require('express');
const router = express.Router();
const leadController = require('../../controllers/leadManagement/leadController');

router.get('/admin/leads/check-mobile', leadController.checkDuplicateMobile);
router.get('/admin/leads/statuses', leadController.getLeadStatuses);
router.get('/admin/leads/sources', leadController.getLeadSources);
router.post('/admin/leads/sources', leadController.createLeadSource);
router.delete('/admin/leads/sources/:id', leadController.deleteLeadSource);
router.get('/admin/leads/classes', leadController.getLeadClasses);
router.get('/admin/leads/counselors', leadController.getLeadCounselors);

router.get('/admin/leads', leadController.getLeads);
router.post('/admin/leads', leadController.createLead);

router.get('/admin/leads/:id', leadController.getLead);
router.put('/admin/leads/:id', leadController.updateLead);
router.delete('/admin/leads/:id', leadController.deleteLead);

module.exports = router;
