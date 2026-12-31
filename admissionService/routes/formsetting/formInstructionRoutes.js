const express = require('express');
const router = express.Router();
const formInstructionController = require('../../controllers/formsetting/formInstructionController');

router.get('/', formInstructionController.getFormInstructions);
router.get('/:id', formInstructionController.getFormInstructionById);
router.post('/', formInstructionController.createFormInstruction);
router.put('/:id', formInstructionController.updateFormInstruction);
router.delete('/:id', formInstructionController.deleteFormInstruction);

module.exports = router;
