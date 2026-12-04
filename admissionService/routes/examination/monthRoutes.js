const express = require('express');
const router = express.Router();
const monthController = require('../../controllers/examination/monthController');

router.post('/', monthController.create);
router.get('/', monthController.getAll);
router.put('/:id', monthController.update);
router.delete('/:id', monthController.delete);

module.exports = router;
