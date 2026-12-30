import express from 'express';
import { login, checkSession } from '../controllers/authController.js';
import * as Common from '../controllers/commonController.js';
import { wrap } from '../utils/routeWrapper.js';
import { visitorUpload } from "../middleware/visitorUpload.js";
import {
  getFeedbackCategories,
  addFeedbackCategory,
  updateFeedbackCategory,
  deleteFeedbackCategory
} from "../controllers/admin/FeedbackCategoryController.js";
import {
  getFeedbackForms,
  addFeedbackForm,
  updateFeedbackForm,
  deleteFeedbackForm
} from "../controllers/admin/FeedbackFormController.js";
import {
  getFeedbackQuestions,
  addFeedbackQuestion,
  updateFeedbackQuestion,
  deleteFeedbackQuestion
} from "../controllers/admin/FeedbackQuestionController.js";
import {
  getQuestionAssignments,
  addQuestionAssignment,
  updateQuestionAssignment,
  deleteQuestionAssignment,
  getFeedbackQuestionsDropdown,
  getFeedbackFormsDropdown
} from "../controllers/admin/FeedbackQuestionAssignmentController.js";
import { 
  getTeacherFeedbackList,
  getTeacherFeedbackAttempt,
  startTeacherFeedbackAttempt,
  saveTeacherFeedbackDraft,
  manuallySubmitTeacherFeedback,
  autoSubmitTeacherFeedback,
  getTeacherFeedbackStatus,
} from "../controllers/admin/TeacherFeedbackController.js";
import { 
  downloadFeedbackReportPDF, 
  downloadStudentFeedbackReport,
  downloadGraphicalFeedbackReport 
} from "../controllers/admin/FeedbackReportController.js";
import { studentDashboardInfo, getStudentSubjectList, getSwitchStudentList, 
  switchStudent, getDashboardDetails } from '../controllers/student/DashboardController.js';
import { getStudentAcademicFees } from '../controllers/student/AccountController.js';
import * as SubPages from '../controllers/student/SubPagesController.js';
import { getStudentFeedbackList } from "../controllers/student/feedbackController.js";
import {
  getFeedbackAttempt,
  startFeedbackAttempt,
  saveFeedbackDraft,
  manuallySubmitFeedback,
  autoSubmitFeedback,
  getFeedbackStatus,
} from "../controllers/student/FeedbackController.js";

const router = express.Router();

// Login and Logout route here
router.post('/auth/login', login);
router.get('/auth/check', checkSession);

router.get('/auth/logout', (req, res) => {
  req.session.destroy();
  res.clearCookie('connect.sid');
  res.json({ status: 'logged out' });
});

// End login and logout route here

router.get('/common/academic-years', Common.listAcademicYears);
router.get('/common/classes', Common.listClassesList);
router.get('/common/teachers', Common.listTeachersList);
router.get('/common/terms/:class_id', Common.getTermsByClass);
router.get('/common/subjects/:class_id', Common.getSubjectsByClass);
router.get('/common/divisions/:class_id', Common.getDivisionsByClass);

router.post('/common/get-class-using-batch-ids', Common.getClassAndDivByBatchIds);
router.post('/common/get-div-using-batch-ids', Common.getClassAndDivByBatchIds);

router.get('/common/get-batch-list', Common.listBatchList);
router.get('/common/get-class-div-using-batch-details/:batchId', Common.getClassDivUsingBatchList);

router.get("/admin/feedback/categories", getFeedbackCategories);
router.post("/admin/feedback/categories", addFeedbackCategory);
router.put("/admin/feedback/categories/:id", updateFeedbackCategory);
router.delete("/admin/feedback/categories/:id", deleteFeedbackCategory);

router.get("/admin/feedback/forms", getFeedbackForms);
router.post("/admin/feedback/forms", addFeedbackForm);
router.put("/admin/feedback/forms/:id", updateFeedbackForm);
router.delete("/admin/feedback/forms/:id", deleteFeedbackForm);

router.get("/admin/feedback/questions", getFeedbackQuestions);
router.post("/admin/feedback/questions", addFeedbackQuestion);
router.put("/admin/feedback/questions/:id", updateFeedbackQuestion);
router.delete("/admin/feedback/questions/:id", deleteFeedbackQuestion);

router.get("/admin/feedback/question-assignments", getQuestionAssignments);
router.post("/admin/feedback/question-assignments", addQuestionAssignment);
router.put("/admin/feedback/question-assignments/:id", updateQuestionAssignment);
router.delete("/admin/feedback/question-assignments/:id", deleteQuestionAssignment);

router.get("/admin/feedback/forms/dropdown", getFeedbackFormsDropdown);
router.get("/admin/feedback/questions/dropdown", getFeedbackQuestionsDropdown);

router.get("/admin/feedback/download-reports", downloadFeedbackReportPDF);
router.get("/admin/feedback/download-student-reports", downloadStudentFeedbackReport);
router.get("/admin/feedback/download-graphical-reports", downloadGraphicalFeedbackReport);

//Teacher Feedback Form API
router.get("/admin/get-teacher-feedback", getTeacherFeedbackList);
router.get("/admin/teacher-feedback/:formId/assignment/:assignmentId",getTeacherFeedbackAttempt);
router.get("/admin/teacher-feedback/:formId/assignment/:assignmentId/attempt",getTeacherFeedbackAttempt);
router.post("/admin/teacher-feedback/:formId/assignment/:assignmentId/start",startTeacherFeedbackAttempt);
router.put("/admin/teacher-feedback/:formId/assignment/:assignmentId/draft",saveTeacherFeedbackDraft);
router.post("/admin/teacher-feedback/:formId/assignment/:assignmentId/submit",manuallySubmitTeacherFeedback);
router.post("/admin/teacher-feedback/:formId/assignment/:assignmentId/auto-submit",autoSubmitTeacherFeedback);
router.get("/admin/teacher-feedback/:formId/assignment/:assignmentId/status", getTeacherFeedbackStatus);

router.get('/student/student-info', studentDashboardInfo);
router.get('/student/get-student-subjects', getStudentSubjectList);
router.get('/student/get-switch-student-lists', getSwitchStudentList);
router.get('/student/get-student-dashboard-details', getDashboardDetails);
router.post('/student/switch-student', switchStudent);

router.get('/student/get-events-list', SubPages.listEvents);
router.get('/student/get-holidays-list', SubPages.listHolidays);
router.get('/student/get-about-institute-details', SubPages.getAboutInstituteDetails);
router.get('/student/get-emergency-contact-details', SubPages.getEmergencyContactDetails);
router.get('/student/get-student-todays-attendance', SubPages.studentTodaysAttendance);
router.get('/student/get-student-monthly-attendance', SubPages.studentMonthlyAttendance);
router.get('/student/get-student-notification', SubPages.getStudentNotification);
router.get('/student/get-student-diary', SubPages.getStudentDiary);
router.get('/student/get-student-timetable', SubPages.getStudentTimeTable);
router.get('/student/get-student-assignment', SubPages.getStudentAssigment);
router.get('/student/get-student-notes', SubPages.getStudentNotes);

router.get('/student/get-student-fees', getStudentAcademicFees);

router.get("/student/get-student-feedback", getStudentFeedbackList);

router.get("/student/:formId/assignments/:assignmentId", getFeedbackAttempt);
router.post("/student/:formId/assignments/:assignmentId/start", startFeedbackAttempt);
router.put("/student/:formId/assignments/:assignmentId/draft", saveFeedbackDraft);
router.post("/student/:formId/assignments/:assignmentId/submit", manuallySubmitFeedback);
router.post("/student/:formId/assignments/:assignmentId/auto-submit", autoSubmitFeedback);
router.get("/student/:formId/assignments/:assignmentId/status", getFeedbackStatus);

export default router;