const express = require('express');
const router = express.Router();
const chapterController = require('../../controllers/syllabus/chapterController');

router.get('/admin/chapters/', chapterController.getChapters);
router.get('/admin/chapters', chapterController.getChapters);
router.post('/admin/chapters/', chapterController.addChapter);
router.post('/admin/chapters', chapterController.addChapter);
router.put('/admin/chapters/:id', chapterController.updateChapter);
router.delete('/admin/chapters/:id', chapterController.deleteChapter);
router.get('/admin/get-chapter/:id', chapterController.getChapterByID);

router.get(
  '/common/get-chapters-list/:class_id/:division_id/:term_id/:subject_id',
  chapterController.getChaptersByClassDivTerSubj
);

module.exports = router;
