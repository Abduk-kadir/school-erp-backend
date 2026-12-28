const express = require('express');
const router = express.Router();
const topicController = require('../../controllers/syllabus/topicController');

router.get('/admin/topics/', topicController.getTopics);
router.get('/admin/topics', topicController.getTopics);
router.post('/admin/topics/', topicController.addTopic);
router.post('/admin/topics', topicController.addTopic);
router.put('/admin/topics/:id', topicController.updateTopic);
router.delete('/admin/topics/:id', topicController.deleteTopic);

router.get('/common/get-topics-list/:chapter_id', topicController.getTopicsByChapters);

module.exports = router;
