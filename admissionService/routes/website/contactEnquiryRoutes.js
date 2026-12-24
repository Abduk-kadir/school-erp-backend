const express = require('express');
const router = express.Router();
const contactEnquiryController = require('../../controllers/website/contactEnquiryController');

router.post('/', contactEnquiryController.create);
router.get('/', contactEnquiryController.getAll);
router.get('/:id', contactEnquiryController.getById);
router.put('/:id', contactEnquiryController.update);
router.delete('/:id', contactEnquiryController.delete);

module.exports = router;
