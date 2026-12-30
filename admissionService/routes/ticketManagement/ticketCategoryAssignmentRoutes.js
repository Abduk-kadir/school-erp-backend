const express = require('express');
const router = express.Router();
const { requireTicketStaff: auth } = require('../../utils/ticketManagementHelper');
const assignmentController = require('../../controllers/ticketManagement/ticketCategoryAssignmentController');

router.get('/admin/ticket/category/assignment/list', auth, assignmentController.getTicketCategoryAssignmentList);
router.get('/admin/ticket/category/assignment/dropdown', auth, assignmentController.ticketCategoryAssignmentDropdown);
router.post('/admin/ticket/category/assignment/check', auth, assignmentController.checkTicketCategoryAssignmentExists);
router.get('/admin/ticket/category/assignment/:user_id', auth, assignmentController.getTicketCategoryAssignment);
router.post('/admin/ticket/category/assignment', auth, assignmentController.createTicketCategoryAssignment);
router.put('/admin/ticket/category/assignment', auth, assignmentController.updateTicketCategoryAssignment);
router.delete('/admin/ticket/category/assignment/:user_id', auth, assignmentController.deleteTicketCategoryAssignment);

module.exports = router;
