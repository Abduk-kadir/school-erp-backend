const express = require('express');
const router = express.Router();
const feedbackCategoryController = require('../../controllers/feedbackSystem/feedbackCategoryController');
const feedbackFormController = require('../../controllers/feedbackSystem/feedbackFormController');
const feedbackQuestionController = require('../../controllers/feedbackSystem/feedbackQuestionController');
const feedbackQuestionAssignmentController = require('../../controllers/feedbackSystem/feedbackQuestionAssignmentController');
const feedbackReportController = require('../../controllers/feedbackSystem/feedbackReportController');
const teacherFeedbackController = require('../../controllers/feedbackSystem/teacherFeedbackController');

router.get('/admin/feedback/categories', feedbackCategoryController.getFeedbackCategories);
router.post('/admin/feedback/categories', feedbackCategoryController.addFeedbackCategory);
router.put('/admin/feedback/categories/:id', feedbackCategoryController.updateFeedbackCategory);
router.delete('/admin/feedback/categories/:id', feedbackCategoryController.deleteFeedbackCategory);

router.get('/admin/feedback/forms/dropdown', feedbackQuestionAssignmentController.getFeedbackFormsDropdown);
router.get('/admin/feedback/forms', feedbackFormController.getFeedbackForms);
router.post('/admin/feedback/forms', feedbackFormController.addFeedbackForm);
router.put('/admin/feedback/forms/:id', feedbackFormController.updateFeedbackForm);
router.delete('/admin/feedback/forms/:id', feedbackFormController.deleteFeedbackForm);

router.get('/admin/feedback/questions/dropdown', feedbackQuestionAssignmentController.getFeedbackQuestionsDropdown);
router.get('/admin/feedback/questions', feedbackQuestionController.getFeedbackQuestions);
router.post('/admin/feedback/questions', feedbackQuestionController.addFeedbackQuestion);
router.put('/admin/feedback/questions/:id', feedbackQuestionController.updateFeedbackQuestion);
router.delete('/admin/feedback/questions/:id', feedbackQuestionController.deleteFeedbackQuestion);

router.get('/admin/feedback/question-assignments', feedbackQuestionAssignmentController.getQuestionAssignments);
router.post('/admin/feedback/question-assignments', feedbackQuestionAssignmentController.addQuestionAssignment);
router.put('/admin/feedback/question-assignments/:id', feedbackQuestionAssignmentController.updateQuestionAssignment);
router.delete('/admin/feedback/question-assignments/:id', feedbackQuestionAssignmentController.deleteQuestionAssignment);

router.get('/admin/feedback/download-reports', feedbackReportController.downloadFeedbackReportPDF);
router.get('/admin/feedback/download-student-reports', feedbackReportController.downloadStudentFeedbackReport);
router.get('/admin/feedback/download-graphical-reports', feedbackReportController.downloadGraphicalFeedbackReport);

router.get('/admin/get-teacher-feedback', teacherFeedbackController.getTeacherFeedbackList);
router.get('/admin/teacher-feedback/:formId/assignment/:assignmentId', teacherFeedbackController.getTeacherFeedbackAttempt);
router.get('/admin/teacher-feedback/:formId/assignment/:assignmentId/attempt', teacherFeedbackController.getTeacherFeedbackAttempt);
router.post('/admin/teacher-feedback/:formId/assignment/:assignmentId/start', teacherFeedbackController.startTeacherFeedbackAttempt);
router.put('/admin/teacher-feedback/:formId/assignment/:assignmentId/draft', teacherFeedbackController.saveTeacherFeedbackDraft);
router.post('/admin/teacher-feedback/:formId/assignment/:assignmentId/submit', teacherFeedbackController.manuallySubmitTeacherFeedback);
router.post('/admin/teacher-feedback/:formId/assignment/:assignmentId/auto-submit', teacherFeedbackController.autoSubmitTeacherFeedback);
router.get('/admin/teacher-feedback/:formId/assignment/:assignmentId/status', teacherFeedbackController.getTeacherFeedbackStatus);

module.exports = router;
