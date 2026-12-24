const express = require('express');
const router = express.Router();
const careerApplicationController = require('../../controllers/website/careerApplicationController');
const { uploadCareerResume } = require('../../middlewares/multerConfig');

router.post('/', uploadCareerResume.single('resume'), careerApplicationController.create);
router.get('/', careerApplicationController.getAll);
router.get('/:id', careerApplicationController.getById);
router.patch('/:id/status', careerApplicationController.updateStatus);
router.put('/:id', uploadCareerResume.single('resume'), careerApplicationController.update);
router.delete('/:id', careerApplicationController.delete);

module.exports = router;
