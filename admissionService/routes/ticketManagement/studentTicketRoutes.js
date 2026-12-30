const express = require('express');
const router = express.Router();
const { requireTicketStudent: auth } = require('../../utils/ticketManagementHelper');
const { uploadTicketAttachments } = require('../../middlewares/multerConfig');
const studentTicketController = require('../../controllers/ticketManagement/studentTicketController');

const attachments = uploadTicketAttachments.array('attachments[]', 3);

router.post('/student/ticket/create', auth, attachments, studentTicketController.createTicket);
router.get('/student/ticket/list', auth, studentTicketController.getTickets);
router.put('/student/ticket/close/:id', auth, studentTicketController.closeTicket);
router.get('/student/ticket/view/:id', auth, studentTicketController.getTicketDetails);
router.post('/student/ticket/reply', auth, attachments, studentTicketController.replyTicket);
router.get('/student/ticket/view-file/:id/:fileNo', auth, studentTicketController.viewAttachment);
router.get('/student/ticket/download/:id/:fileNo', auth, studentTicketController.downloadAttachment);
router.get('/student/ticket/category/dropdown', auth, studentTicketController.ticketCategoryDropdown);

module.exports = router;
