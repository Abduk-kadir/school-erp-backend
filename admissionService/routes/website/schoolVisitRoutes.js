const express = require('express');
const router = express.Router();
const schoolVisitController = require('../../controllers/website/schoolVisitController');

router.post('/', schoolVisitController.create);
router.get('/', schoolVisitController.getAll);
router.get('/:id', schoolVisitController.getById);
router.put('/:id', schoolVisitController.update);
router.delete('/:id', schoolVisitController.delete);

module.exports = router;
