const express = require('express');
const router = express.Router();
const admissionFormSettingController = require('../../controllers/formsetting/admissionFormSettingController');

router.get('/', admissionFormSettingController.getAdmissionFormSettings);
router.get('/class/:classid', admissionFormSettingController.getAdmissionFormSettingByClass);
router.get('/:id', admissionFormSettingController.getAdmissionFormSettingById);
router.post('/', admissionFormSettingController.createAdmissionFormSetting);
router.put('/:id', admissionFormSettingController.updateAdmissionFormSetting);
router.delete('/:id', admissionFormSettingController.deleteAdmissionFormSetting);

module.exports = router;
