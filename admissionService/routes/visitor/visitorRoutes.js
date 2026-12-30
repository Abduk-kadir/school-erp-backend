const express = require('express');
const router = express.Router();
const { uploadVisitorPhoto } = require('../../middlewares/multerConfig');
const visitorController = require('../../controllers/visitor/visitorController');

router.get('/admin/visitors/list', visitorController.getVisitors);
router.post('/admin/visitors/create', uploadVisitorPhoto.single('photo'), visitorController.createVisitor);
router.get('/admin/visitors/:id', visitorController.getVisitor);
router.put('/admin/visitors/update/:id', uploadVisitorPhoto.single('photo'), visitorController.updateVisitor);
router.delete('/admin/visitors/delete/:id', visitorController.deleteVisitor);

module.exports = router;
