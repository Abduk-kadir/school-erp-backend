const express = require('express');
const router = express.Router();
const leadFollowupController = require('../../controllers/leadManagement/leadFollowupController');

router.get('/admin/leads/follow-ups/types', leadFollowupController.getFollowUpTypes);
router.get('/admin/leads/follow-ups/statuses', leadFollowupController.getFollowUpStatuses);
router.get('/admin/leads/follow-ups/leads', leadFollowupController.getFollowUpLeads);
router.get('/admin/leads/follow-ups', leadFollowupController.getFollowUps);
router.post('/admin/leads/follow-ups', leadFollowupController.createFollowUp);
router.get('/admin/leads/follow-ups/:id', leadFollowupController.getFollowUp);
router.put('/admin/leads/follow-ups/:id', leadFollowupController.updateFollowUp);
router.patch('/admin/leads/follow-ups/:id/complete', leadFollowupController.completeFollowUp);
router.delete('/admin/leads/follow-ups/:id', leadFollowupController.deleteFollowUp);

module.exports = router;
