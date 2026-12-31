const express = require('express');
const sequelize = require('./models').sequelize; // From models/index.js


const cors=require('cors')
const app = express();
const path = require('path');
const startAllJobs = require('./jobs/index.js');

//const dbSwitcher = require('./middlewares/dbSwitcher');
//const dbRoutes = require('./routes/dbRoutes');

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));
app.use(cors()); 

//app.use(dbSwitcher);

const roleRoutes = require('./routes/roleRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const classRoutes = require('./routes/classRoutes');
const classDivMapMasterRoutes = require('./routes/classDivMapMasterRoutes');
const staffclassmapRoutes = require('./routes/staffclassmapRoutes');
const batchRoutes = require('./routes/batchRoutes');
const timetableRoutes = require('./routes/timetable/timetableRoutes');
const assignmentRoutes = require('./routes/assignment/assignmentRoutes');
const notesRoutes = require('./routes/notes/notesRoutes');
const diaryRoutes = require('./routes/diary/diaryRoutes');
const preodictestRoutes = require('./routes/preodictest/preodictestRoutes');
const preodictestmarkentryRoutes = require('./routes/preodictest/preodictestmarkentryRoutes');
const studentnotificationRoutes = require('./routes/studentnotification/studentnotificationRoutes');
const casteRoutes = require('./routes/casteRoutes');
const divisionRoutes = require('./routes/divisionRoutes');
const physicallyDisableRoutes = require('./routes/phisallyDisableRoute');
const formRoutes=require('./routes/formRoutes')
const personalInformationRoutes = require("./routes/personalInformationRoute");
const parmanentPersonalInformationRoutes = require('./routes/parmanentPersonalInformationRoutes');
const subjectRoutes = require('./routes/subjectRoute');
const categoryRoutes=require('./routes/catergoryRoute')
const documentTypeRoutes = require('./routes/documentTypeRoute');
const requirementDocumentRoutes = require('./routes/requirementDocumentRoutes');
const studentDocumentRoutes = require('./routes/studentDocumentRoutes');
const programRoutes = require('./routes/programRoutes');
const programSubjectRoutes = require('./routes/programSubjectRoutes');
const electiveBasketRoutes = require('./routes/electiveBasketRoutes');
const studentSubjectRoutes = require('./routes/studentSubjectRoutes');
const declarationRoutes = require('./routes/declarationRoutes');
const studentDeclarationRoutes = require('./routes/studentDeclarationRoutes');
const instituteRoutes=require('./routes/instituteRoutes')
const formStatusRoutes=require('./routes/formStatusRoute')
const routeRouter = require('./routes/routeRoutes');
const subrouteRouter = require('./routes/subRouteRoutes');
const studentTransportRoutes = require('./routes/studentTransportRoutes');
const otherInformationRoutes = require('./routes/otherInformationRoutes');
const educationDetailRoutes=require('./routes/educationalDetailRoutes')
const parentParticularRoutes=require('./routes/parentParticularRoute')
const classFiledRoutes=require('./routes/classFieldRoutes')
const admissionConformRoutes=require('./routes/admissionComformRoutes')
const seatAllotmentRoutes = require('./routes/seatAllotmentRoutes');
const classwiseSchoolRoutes=require('./routes/classwiseSchoolRoutes')
const admissionpdfRoutes = require('./routes/admissionPdfRoutes');
const studentDownloadDataRoutes = require('./routes/studentDownloadDataRoute');
const bankDetailsRouter = require('./routes/Fee/Bank/bankDetailRoutes');
const banksRouter = require('./routes/Fee/Bank/bankRoutes');
const feeHeadRoutes = require('./routes/Fee/Bank/feeHeadRoutes');
const paymentSettingRoutes = require('./routes/Fee/Bank/paymentSettingRoutes');
const feeGroupRoutes = require('./routes/Fee/feeGroupRoutes');
const feeCollectionRoutes = require('./routes/Fee/feeCollectionRoutes');
const studentFeeRoutes = require('./routes/Fee/studentFeeRoutes');
const canteenFeeRoutes = require('./routes/Fee/canteenFeeRoutes');
const admissionFeeRoutes = require('./routes/Fee/admissionFeeRoutes');
const transportFeeRoutes = require('./routes/Fee/transportFeeRoutes');
const studentFeeGroupDetailpriceSplitRoutes = require('./routes/Fee/studentFeeGroupDetailpriceSplitRoutes');
const fineRoutes = require('./routes/Fee/fineRoutes');
const fineAssignedRoutes = require('./routes/Fee/fineAssignedRoutes');
const studentfineRoutes = require('./routes/Fee/studentfineRoutes');
const feeRecordMonthlyRoutes = require('./routes/feeRecordMonthlyRoutes');
const errorRoutes=require('./routes/errorRoutes')
const adminDashBoardRoutes = require('./routes/adminDashBoardRoutes');
const staffRegistrationRoutes = require('./routes/staffRegistrationRoutes');
const feesTypeRoutes = require('./routes/feesTypeRoutes');
const inOutAttendanceRoutes = require('./routes/attendance/inOutAttendanceRoutes');
const staffInAndOutAttendanceRoutes = require('./routes/attendance/staffInAndOutAttendanceRoutes');
const attendanceLecturewiseRoutes = require('./routes/attendance/attendanceLecturewiseRoutes');
const holidarmasterRoutes = require('./routes/holidarmaster/holidarmasterRoutes');
const eventmasterRoutes = require('./routes/eventmaster/eventmasterRoutes');
const aboutInstituteRoute = require('./routes/aboutinstitute/aboutInstituteRoute');
const carsoulRoutes = require('./routes/carsoul/carsoulRoutes');
const othercrousalRoutes = require('./routes/othercrousal/othercrousalRoutes');
const designationRoutes = require('./routes/designationRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const titleRoutes = require('./routes/titleRoutes');
const genderRoutes = require('./routes/genderRoutes');
const rfidRoutes = require('./routes/rfidRoutes');
const semesterRoutes = require('./routes/semesterRoutes');
const studenttypeRoutes = require('./routes/studenttypeRoutes');
const attendanceCronRecordRoutes = require('./routes/attendanceCronRecordRoutes');
const studentDashboardRoutes = require('./routes/studentDashboard/studentDashboardRoutes');
const accessRoleRoutes = require('./routes/accessPermission/roleRoutes');
const moduleRoutes = require('./routes/accessPermission/moduleRoutes');
const rolePermissionRoutes = require('./routes/accessPermission/rolePermissionRoutes');
const staffPermissionRoutes = require('./routes/accessPermission/staffPermissionRoutes');
const gradeScaleRoutes = require('./routes/examination/gradeScaleRoutes');
const componentRoutes = require('./routes/examination/componentRoutes');
const termRoutes = require('./routes/examination/termRoutes');
const assessmentGroupRoutes = require('./routes/examination/assessmentGroupRoutes');
const examConfigureRoutes = require('./routes/examination/examConfigureRoutes');
const examNameRoutes = require('./routes/examination/examNameRoutes');
const examSchemeRoutes = require('./routes/examination/examSchemeRoutes');
const examAssessmentRoutes = require('./routes/examination/examAssessmentRoutes');
const assessmentComponentRoutes = require('./routes/examination/assessmentComponentRoutes');
const resultMarkEntryListRoutes = require('./routes/examination/resultMarkEntryListRoutes');
const studentCoScholasticMarkRoutes = require('./routes/examination/studentCoScholasticMarkRoutes');
const descriptiveRemarkRoutes = require('./routes/examination/descriptiveRemarkRoutes');
const assignDescriptiveRemarkRoutes = require('./routes/examination/assignDescriptiveRemarkRoutes');
const workingDayAssignmentRoutes = require('./routes/examination/workingDayAssignmentRoutes');
const monthRoutes = require('./routes/examination/monthRoutes');
const resultAttendanceRoutes = require('./routes/examination/resultAttendanceRoutes');
const personalityQuestionRoutes = require('./routes/examination/personalityQuestionRoutes');
const personalityAnswerRoutes = require('./routes/examination/personalityAnswerRoutes');
const assignPersonalityQuestionToClassRoutes = require('./routes/examination/assignPersonalityQuestionToClassRoutes');
const assignPersonalityAnswerToStudentRoutes = require('./routes/examination/assignPersonalityAnswerToStudentRoutes');
const admissionEnquiryRoutes = require('./routes/website/admissionEnquiryRoutes');
const contactEnquiryRoutes = require('./routes/website/contactEnquiryRoutes');
const schoolVisitRoutes = require('./routes/website/schoolVisitRoutes');
const careerApplicationRoutes = require('./routes/website/careerApplicationRoutes');
const syllabusChapterRoutes = require('./routes/syllabus/chapterRoutes');
const syllabusTopicRoutes = require('./routes/syllabus/topicRoutes');
const syllabusLectureRoutes = require('./routes/syllabus/lectureRoutes');
const visitorRoutes = require('./routes/visitor/visitorRoutes');
const visitorVisitRoutes = require('./routes/visitor/visitorVisitRoutes');
const employeeTodoRoutes = require('./routes/employeeTodo/employeeTodoRoutes');
const employeeTodoCalendarRoutes = require('./routes/employeeTodo/employeeTodoCalendarRoutes');
const leadFollowupRoutes = require('./routes/leadManagement/leadFollowupRoutes');
const leadRoutes = require('./routes/leadManagement/leadRoutes');
const ticketCategoryRoutes = require('./routes/ticketManagement/ticketCategoryRoutes');
const ticketCategoryAssignmentRoutes = require('./routes/ticketManagement/ticketCategoryAssignmentRoutes');
const ticketRoutes = require('./routes/ticketManagement/ticketRoutes');
const studentTicketRoutes = require('./routes/ticketManagement/studentTicketRoutes');
const feedbackRoutes = require('./routes/feedbackSystem/feedbackRoutes');
const admissionFormSettingRoutes = require('./routes/formsetting/admissionFormSettingRoutes');
const formInstructionRoutes = require('./routes/formsetting/formInstructionRoutes');

//start all jobs
 startAllJobs();

//notification worker start                 
const worker = require('./workers/notificationWorker.js');
//const rfidWorker = require('./workers/rfidWorker.js');

// Optional: Add more event listeners
worker.on('completed', (job) => {
  console.log(`✅ Job ${job.id} completed successfully`);
});

worker.on('failed', (job, err) => {
  console.error(`❌ Job ${job.id} failed:`, err.message);
});

worker.on('error', (err) => {
  console.error('Worker Error:', err);
});

/*
rfidWorker.on('completed', (job) => {
  console.log(`✅ RFID Job ${job.id} completed`, job.returnvalue);
});

rfidWorker.on('failed', (job, err) => {
  console.error(`❌ RFID Job ${job?.id} failed:`, err.message);
});

rfidWorker.on('error', (err) => {
  console.error('RFID Worker Error:', err);
});
*/

console.log('🚀 Notification Worker Started Successfully');
//console.log('🚀 RFID Attendance Worker Started Successfully');

//app.use('/api/db', dbRoutes);
app.use('/api/in-out-attendance', inOutAttendanceRoutes);
app.use('/api/staff-in-out-attendance', staffInAndOutAttendanceRoutes);
app.use('/api/attendance-cron-records', attendanceCronRecordRoutes);
app.use('/api/attendance-lecturewise', attendanceLecturewiseRoutes);
app.use('/api/holiday-masters', holidarmasterRoutes);
app.use('/api/event-masters', eventmasterRoutes);
app.use('/api/about-institute', aboutInstituteRoute);
app.use('/api/carsoul', carsoulRoutes);
app.use('/api/othercrousal', othercrousalRoutes);
app.use('/api/designations', designationRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/titles', titleRoutes);
app.use('/api/genders', genderRoutes);
app.use('/api/rfid', rfidRoutes);
app.use('/api/semesters', semesterRoutes);
app.use('/api/studenttypes', studenttypeRoutes);


app.use('/api/error',errorRoutes)
app.use('/api/admin-dashboard', adminDashBoardRoutes);
app.use('/api/staff', staffRegistrationRoutes);
app.use('/api/access-roles', accessRoleRoutes);
app.use('/api/modules', moduleRoutes);
app.use('/api/role-permissions', rolePermissionRoutes);
app.use('/api/staff-permissions', staffPermissionRoutes);

//examination module routes
app.use('/api/grade-scales', gradeScaleRoutes);
app.use('/api/components', componentRoutes);
app.use('/api/terms', termRoutes);
app.use('/api/assessment-groups', assessmentGroupRoutes);
app.use('/api/exam-configures', examConfigureRoutes);
app.use('/api/exam-names', examNameRoutes);
app.use('/api/exam-schemes', examSchemeRoutes);
app.use('/api/exam-assessments', examAssessmentRoutes);
app.use('/api/assessment-components', assessmentComponentRoutes);
app.use('/api/result-mark-entry-lists', resultMarkEntryListRoutes);
app.use('/api/student-co-scholastic-marks', studentCoScholasticMarkRoutes);
app.use('/api/descriptive-remarks', descriptiveRemarkRoutes);
app.use('/api/assign-descriptive-remarks', assignDescriptiveRemarkRoutes);
app.use('/api/working-day-assignments', workingDayAssignmentRoutes);
app.use('/api/months', monthRoutes);
app.use('/api/result-attendances', resultAttendanceRoutes);
app.use('/api/personality-questions', personalityQuestionRoutes);
app.use('/api/personality-answers', personalityAnswerRoutes);
app.use(
  '/api/assign-personality-question-answer-to-classes',
  assignPersonalityQuestionToClassRoutes
);
app.use(
  '/api/assign-personality-answer-to-students',
  assignPersonalityAnswerToStudentRoutes
);


//fee module routes
app.use('/api/fees', feeCollectionRoutes);
app.use('/api/student-fees', studentFeeRoutes);
app.use('/api/canteen-fees', canteenFeeRoutes);
app.use('/api/admission-fees', admissionFeeRoutes);
app.use('/api/transport-fees', transportFeeRoutes);
app.use('/api/student-fee-installment-splits', studentFeeGroupDetailpriceSplitRoutes);
app.use('/api/fines', fineRoutes);
app.use('/api/fine-assigned', fineAssignedRoutes);
app.use('/api/student-fines', studentfineRoutes);
app.use('/api/fee-record-monthly', feeRecordMonthlyRoutes);


app.use('/api/fee-heads', feeHeadRoutes);
app.use('/api/fee-groups', feeGroupRoutes);
app.use('/api/fees-types', feesTypeRoutes);

app.use('/api/banks', banksRouter);
app.use('/api/bank-details', bankDetailsRouter);
app.use('/api/payment-settings', paymentSettingRoutes);


//fee module end here


//admission routes

app.use('/api/studentData-download', studentDownloadDataRoutes);
app.use('/api/admission', admissionpdfRoutes);
app.use('/api/classwise-institute', classwiseSchoolRoutes);
app.use('/api/seat-allotments', seatAllotmentRoutes);
app.use('/api/admission-conform', admissionConformRoutes);
app.use('/api/class-fields', classFiledRoutes);
app.use('/api/parent-particular', parentParticularRoutes);
app.use('/api/educational-detail', educationDetailRoutes);
app.use('/api/other-information', otherInformationRoutes);
app.use('/api/student-transport', studentTransportRoutes);
app.use('/api/subroutes', subrouteRouter);
app.use('/api/routes', routeRouter);
app.use('/api/form-status', formStatusRoutes);
app.use('/api/institute', instituteRoutes);
app.use('/api/student-declarations', studentDeclarationRoutes);
app.use('/api/declarations', declarationRoutes);
app.use('/api/studentsubjects', studentSubjectRoutes);
app.use('/api/elective-baskets', electiveBasketRoutes);

app.use('/api/program-subjects', programSubjectRoutes);
app.use('/api/programs', programRoutes);

app.use('/api/student-documents', studentDocumentRoutes);
const { UPLOAD_ROOT } = require('./middlewares/multerConfig');
app.use('/uploads', express.static(UPLOAD_ROOT));



app.use('/api/document-types', documentTypeRoutes);
app.use('/api/requirement-documents', requirementDocumentRoutes);


app.use('/api/categories',categoryRoutes)
app.use('/api/subjects', subjectRoutes);
app.use("/api/personal-information", personalInformationRoutes);
app.use('/api/parmanent-personal-information', parmanentPersonalInformationRoutes);
app.use('/api/physically-disable', physicallyDisableRoutes);
app.use('/api/divisions', divisionRoutes);
app.use('/api/castes', casteRoutes);
app.use('/api/batches', batchRoutes);
app.use('/api/timetables', timetableRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/diaries', diaryRoutes);
app.use('/api/preodictests', preodictestRoutes);
app.use('/api/preodictest-mark-entries', preodictestmarkentryRoutes);
app.use('/api/student-notifications', studentnotificationRoutes);
app.use('/api/student-dashboard', studentDashboardRoutes);
//website routes
app.use('/api/website/admission-enquiries', admissionEnquiryRoutes);
app.use('/api/website/contact-enquiries', contactEnquiryRoutes);
app.use('/api/website/school-visits', schoolVisitRoutes);
app.use('/api/website/career-applications', careerApplicationRoutes);

//syllabus tracking routes
app.use('/api', syllabusChapterRoutes);
app.use('/api', syllabusTopicRoutes);
app.use('/api', syllabusLectureRoutes);

//visitor management routes
app.use('/api', visitorRoutes);
app.use('/api', visitorVisitRoutes);

//employee todo routes
app.use('/api', employeeTodoRoutes);
app.use('/api', employeeTodoCalendarRoutes);

//lead management routes (follow-ups first so /admin/leads/:id does not shadow them)
app.use('/api', leadFollowupRoutes);
app.use('/api', leadRoutes);

//ticket management routes
app.use('/api', ticketCategoryRoutes);
app.use('/api', ticketCategoryAssignmentRoutes);
app.use('/api', ticketRoutes);
app.use('/api', studentTicketRoutes);
app.use('/api', feedbackRoutes);
app.use('/api/admission-form-settings', admissionFormSettingRoutes);
app.use('/api/form-instructions', formInstructionRoutes);

app.use('/api/classes', classRoutes);
app.use('/api/class-div-map-masters', classDivMapMasterRoutes);
app.use('/api/staff-class-maps', staffclassmapRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api',formRoutes);



const globalError = require('./middlewares/globalError');
app.use(globalError);




// Routes


// Sync DB and start (for dev; use migrations in prod)

sequelize.sync().then(() => {
  console.log('DB connected');
}).catch(err => console.error('DB error:', err));

module.exports = app;