const express = require('express');
const router = express.Router();
const admissionEnquiryController = require('../../controllers/website/admissionEnquiryController');

router.post('/', admissionEnquiryController.create);
router.get('/', admissionEnquiryController.getAll);
router.get('/:id', admissionEnquiryController.getById);
router.put('/:id', admissionEnquiryController.update);
router.delete('/:id', admissionEnquiryController.delete);

module.exports = router;
