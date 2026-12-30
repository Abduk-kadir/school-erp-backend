const express = require('express');
const router = express.Router();
const { requireTicketStaff: auth } = require('../../utils/ticketManagementHelper');
const ticketCategoryController = require('../../controllers/ticketManagement/ticketCategoryController');

router.get('/admin/ticket/category/list', auth, ticketCategoryController.getTicketCategoryList);
router.get('/admin/ticket/category/dropdown', auth, ticketCategoryController.ticketCategoryDropdown);
router.get('/admin/ticket/category/:id', auth, ticketCategoryController.getTicketCategory);
router.get('/admin/ticket/category/details/:id', auth, ticketCategoryController.ticketCategoryDetails);
router.post('/admin/ticket/category/create', auth, ticketCategoryController.createTicketCategory);
router.put('/admin/ticket/category/update/:id', auth, ticketCategoryController.updateTicketCategory);
router.delete('/admin/ticket/category/delete/:id', auth, ticketCategoryController.deleteTicketCategory);
router.post('/admin/ticket/category/change-status', auth, ticketCategoryController.changeTicketCategoryStatus);
router.post('/admin/ticket/category/check-name', auth, ticketCategoryController.checkCategoryExists);

module.exports = router;
