const express = require('express');
const router = express.Router();
const { requireTicketStaff: auth } = require('../../utils/ticketManagementHelper');
const { uploadTicketAttachments } = require('../../middlewares/multerConfig');
const ticketController = require('../../controllers/ticketManagement/ticketController');

const attachments = uploadTicketAttachments.array('attachments[]', 3);

router.post('/admin/ticket/create', auth, attachments, ticketController.createTicket);
router.get('/admin/ticket/list', auth, ticketController.getTickets);
router.put('/admin/ticket/close/:id', auth, ticketController.closeTicket);
router.get('/admin/ticket/view/:id', auth, ticketController.getTicketDetails);
router.post('/admin/ticket/reply', auth, attachments, ticketController.replyTicket);
router.get('/admin/ticket/view-file/:id/:fileNo', auth, ticketController.viewAttachment);
router.get('/admin/ticket/download/:id/:fileNo', auth, ticketController.downloadAttachment);
router.get('/admin/ticket/category/:category_id/classes', auth, ticketController.getCategoryClassDivision);
router.get('/admin/ticket/dashboard-count', auth, ticketController.getTicketDashboardCount);

module.exports = router;
