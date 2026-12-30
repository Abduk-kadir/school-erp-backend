const modelCache = new WeakMap();

import { Sequelize } from 'sequelize';
import { getDB } from '../config/db.js';

import AcademicYearModel from './AcademicYear.js';
import AssignClassCompulsarySubjectModel from './AssignClassCompulsarySubject.js';
import AssignClassCompulsarySubjectDetailsModel from './AssignClassCompulsarySubjectDetails.js';
import AssignmentModel from './Assignment.js';
import AttendanceModel from './Attendance.js';
import StaffAttendanceModel from './StaffAttendance.js';
import BatchTimeModel from './BatchTime.js';
import ClassModel from './Class.js';
import CommunicationModel from './Communication.js';
import CommunicationDetailsModel from './CommunicationDetails.js';
import DiaryModel from './Diary.js';
import DivisionModel from './Division.js';
import EventMasterModel from './EventMaster.js';
import HolidayModel from './Holiday.js';
import NoteModel from './Note.js';
import PageModel from './Page.js';
import RoleModel from './Role.js';
import StudentModel from './Student.js';
import SubjectModel from './Subject.js';
import SubToStudentMasterModel from './SubToStudentMaster.js';
import TempStudentModel from './TempStudent.js';
import TempStudentSubjectDetailsModel from './TempStudentSubjectDetails.js';
import TimeTableModel from './TimeTable.js';
import UsersModel from './Users.js';
import TermModel from './Term.js';
import ChaptersModel from './Chapters.js';
import TopicModel from './Topic.js';
import LecturesModel from './Lectures.js';
import LecturesDetailsModel from './LecturesDetails.js';
import StudentEnquiryModel from './StudentEnquiry.js';
import StudentEnquiryDetailsModel from './StudentEnquiryDetails.js';

import UserDetailsModel from './UserDetails.js';
import DepartmentModel from './Department.js';
import DesignationModel from './Designation.js';

import LeadModel from './Lead.js';
import LeadStatusModel from './LeadStatus.js';
import LeadSourceModel from './LeadSource.js';
import LeadFollowupModel from './LeadFollowup.js';
import LeadNotificationModel from './LeadNotification.js';

import Visitor from "./Visitor.js";
import VisitorVisit from "./VisitorVisit.js";

import FeedbackFormsModel from './FeedbackForms.js';
import FeedbackCategoryModel from './FeedbackCategory.js';
import FeedbackQuestionsModel from './FeedbackQuestions.js';
import FeedbackOptionsModel from './FeedbackOptions.js';
import FeedbackQueAssignmentSettingsModel from './FeedbackQueAssignmentSettings.js';
import FeedbackSubmissionsModel from './FeedbackSubmissions.js';
import FeedbackAnswersModel from './FeedbackAnswers.js';
import FeedbackAnswerOptionsModel from './FeedbackAnswerOptions.js';

export function initModels(sequelize) {

    if (modelCache.has(sequelize)) {
        return modelCache.get(sequelize);
    }

    const models = {};

    models.AcademicYear = AcademicYearModel(sequelize);
    models.Student = StudentModel(sequelize);
    models.TempStudentSubjectDetails = TempStudentSubjectDetailsModel(sequelize);
    models.SubToStudentMaster = SubToStudentMasterModel(sequelize);
    models.AssignClassCompulsarySubject = AssignClassCompulsarySubjectModel(sequelize);
    models.AssignClassCompulsarySubjectDetails = AssignClassCompulsarySubjectDetailsModel(sequelize);
    models.Attendance = AttendanceModel(sequelize);
    models.StaffAttendance = StaffAttendanceModel(sequelize);
    models.Communication = CommunicationModel(sequelize);
    models.CommunicationDetails = CommunicationDetailsModel(sequelize);
    models.Diary = DiaryModel(sequelize);
    models.Users = UsersModel(sequelize);
    models.Subject = SubjectModel(sequelize);
    models.TimeTable = TimeTableModel(sequelize);
    models.Assignment = AssignmentModel(sequelize);
    models.Note = NoteModel(sequelize);
    models.BatchTime = BatchTimeModel(sequelize);
    models.Class = ClassModel(sequelize);
    models.Division = DivisionModel(sequelize);
    models.EventMaster = EventMasterModel(sequelize);
    models.Holiday = HolidayModel(sequelize);
    models.Page = PageModel(sequelize);
    models.Role = RoleModel(sequelize);
    models.TempStudent = TempStudentModel(sequelize);

    models.Term = TermModel(sequelize);
    models.Chapters = ChaptersModel(sequelize);
    models.Topic = TopicModel(sequelize);
    models.Lectures = LecturesModel(sequelize);
    models.LecturesDetails = LecturesDetailsModel(sequelize);
    
    models.StudentEnquiry = StudentEnquiryModel(sequelize);
    models.StudentEnquiryDetails = StudentEnquiryDetailsModel(sequelize);

    models.UserDetails = UserDetailsModel(sequelize);
    models.Department = DepartmentModel(sequelize);
    models.Designation = DesignationModel(sequelize);

    models.Lead = LeadModel(sequelize);
    models.LeadStatus = LeadStatusModel(sequelize);
    models.LeadSource = LeadSourceModel(sequelize);
    models.LeadFollowup = LeadFollowupModel(sequelize);
    models.LeadNotification = LeadNotificationModel(sequelize);

    models.Visitor = Visitor(sequelize);
    models.VisitorVisit = VisitorVisit(sequelize);
    
    // Associations
    models.Communication.belongsTo(models.Users, { foreignKey: 'added_by' });
    
    models.Communication.hasMany(models.CommunicationDetails, { foreignKey: 'communication_id' });
    models.CommunicationDetails.belongsTo(models.Communication, { foreignKey: 'communication_id' });
    
    models.Diary.belongsTo(models.Class, { foreignKey: 'class' });
    models.Diary.belongsTo(models.Users, { foreignKey: 'added_by' });
    models.Diary.belongsTo(models.Subject, { foreignKey: 'subject_id' });

    models.Note.belongsTo(models.Class, { foreignKey: 'class_id' });
    models.Note.belongsTo(models.Division, { foreignKey: 'division_id' });
    models.Note.belongsTo(models.Users, { foreignKey: 'added_by' });
    models.Note.belongsTo(models.Subject, { foreignKey: 'subject_id' });

    models.Assignment.belongsTo(models.Class, { foreignKey: 'class_id' });
    models.Assignment.belongsTo(models.Division, { foreignKey: 'division_id' });
    models.Assignment.belongsTo(models.Users, { foreignKey: 'added_by' });
    models.Assignment.belongsTo(models.Subject, { foreignKey: 'subject_id' });

    models.TimeTable.belongsTo(models.Class, { foreignKey: 'class_id' });
    models.TimeTable.belongsTo(models.Division, { foreignKey: 'division_id' });
    models.TimeTable.belongsTo(models.Users, { foreignKey: 'added_by' });
    
    models.Student.belongsTo(models.Class, { foreignKey: 'course_applied' });
    models.Student.belongsTo(models.Division, { foreignKey: 'division' });

    models.TempStudent.belongsTo(models.Class, { foreignKey: 'course_applied' });
    models.TempStudent.belongsTo(models.Division, { foreignKey: 'division' });


    models.Chapters.belongsTo(models.Class, { foreignKey: 'class_id' });
    models.Chapters.belongsTo(models.Division, { foreignKey: 'division_id' });
    models.Chapters.belongsTo(models.Term, { foreignKey: 'term_id' });
    models.Chapters.belongsTo(models.Subject, { foreignKey: 'subject_id', as: 'subject' });

    models.Topic.belongsTo(models.Chapters, { foreignKey: 'chapter_id' });

    models.Users.hasOne(models.UserDetails, { foreignKey: 'user_id' });
    models.Department.hasMany(models.UserDetails, { foreignKey: 'department' });
    models.Designation.hasMany(models.UserDetails, { foreignKey: 'designation' });

    models.UserDetails.belongsTo(models.Users, { foreignKey: 'user_id' });
    models.UserDetails.belongsTo(models.Department, { foreignKey: 'department' });
    models.UserDetails.belongsTo(models.Designation, { foreignKey: 'designation' });

    /*models.Lectures.belongsTo(models.Class, { foreignKey: 'class_id' });
    models.Lectures.belongsTo(models.Division, { foreignKey: 'division_id' });
    models.Lectures.belongsTo(models.Term, { foreignKey: 'term_id' });
    models.Lectures.belongsTo(models.Subject, { foreignKey: 'subject_id' });
    models.Lectures.belongsTo(models.Chapters, { foreignKey: 'chapter_id' });
    models.Lectures.belongsTo(models.Users, { foreignKey: 'teacher_id' });

    models.Chapters.hasMany(models.Topic, { foreignKey: "chapter_id" });
    models.Lectures.hasMany(models.LecturesDetails, { foreignKey: "lecture_id" });

    models.LecturesDetails.belongsTo(models.Topic, { foreignKey: 'topic_id' });
    models.LecturesDetails.belongsTo(models.Lectures, { foreignKey: 'lecture_id' });*/

    models.Topic.belongsTo(models.Chapters, { foreignKey: 'chapter_id' });
    models.Chapters.hasMany(models.Topic, { foreignKey: 'chapter_id' });
    models.Lectures.belongsTo(models.Users, { foreignKey: 'teacher_id' });
    models.Lectures.belongsTo(models.Class, { foreignKey: 'class_id' });
    models.Lectures.belongsTo(models.Division, { foreignKey: 'division_id' });
    models.Lectures.belongsTo(models.Term, { foreignKey: 'term_id' });
    models.Lectures.belongsTo(models.Subject, { foreignKey: 'subject_id' });
    models.Lectures.belongsTo(models.Chapters, { foreignKey: 'chapter_id' });
    
    models.Lectures.hasMany(models.LecturesDetails, { foreignKey: 'lecture_id' });

    models.LecturesDetails.belongsTo(models.Lectures, { foreignKey: 'lecture_id' });
    models.LecturesDetails.belongsTo(models.Topic, { foreignKey: 'topic_id' });

    models.StudentEnquiry.belongsTo(models.Class, { foreignKey: 'admission_class' });
    models.StudentEnquiry.hasMany(models.StudentEnquiryDetails, { foreignKey: 'enquiry_id', as: 'details' });
    models.StudentEnquiryDetails.belongsTo(models.StudentEnquiry, { foreignKey: 'enquiry_id' });
    models.StudentEnquiryDetails.belongsTo(models.Users, { foreignKey: 'added_by' });

    models.Student.hasMany(models.Attendance, { foreignKey: "regi_id",sourceKey: 'regi_id' });
    models.Attendance.belongsTo(models.Student, { foreignKey: "regi_id", targetKey: 'regi_id' });

    /* ========================= LEAD MANAGEMENT ========================= */

    models.Lead.belongsTo(models.Class, { foreignKey: 'class_id', as: 'applyingClass' });
    models.Class.hasMany(models.Lead, { foreignKey: 'class_id', as: 'leads' });
    models.Lead.belongsTo(models.Users, { foreignKey: 'counselor_id', as: 'counselor' });
    models.Users.hasMany(models.Lead, { foreignKey: 'counselor_id', as: 'assignedLeads' });
    models.Lead.belongsTo(models.Users, { foreignKey: 'created_by', as: 'createdBy' });
    models.Lead.belongsTo(models.Users, { foreignKey: 'updated_by', as: 'updatedBy' });
    models.Lead.belongsTo(models.LeadStatus, { foreignKey: 'status_id', as: 'status' });
    models.LeadStatus.hasMany(models.Lead, { foreignKey: 'status_id', as: 'leads' });
    models.Lead.belongsTo(models.LeadSource, { foreignKey: 'lead_source_id', as: 'source' });
    models.LeadSource.hasMany(models.Lead, { foreignKey: 'lead_source_id', as: 'leads' });
    models.Lead.hasMany(models.LeadFollowup, { foreignKey: 'lead_id', as: 'followups' });
    models.LeadFollowup.belongsTo(models.Lead, { foreignKey: 'lead_id', as: 'lead' });
    models.LeadFollowup.belongsTo(models.Users, { foreignKey: 'counselor_id', as: 'counselor' });
    models.LeadFollowup.belongsTo(models.Users, { foreignKey: 'created_by', as: 'createdBy' });
    models.Lead.hasMany(models.LeadNotification, { foreignKey: 'lead_id', as: 'notifications' });
    models.LeadNotification.belongsTo(models.Lead, { foreignKey: 'lead_id', as: 'lead' });
    models.LeadFollowup.hasMany(models.LeadNotification, { foreignKey: 'followup_id', as: 'notifications'});
    models.LeadNotification.belongsTo(models.LeadFollowup, { foreignKey: 'followup_id', as: 'followup'});
    models.LeadNotification.belongsTo(models.Users, { foreignKey: 'user_id', as: 'user'});

    models.Visitor.belongsTo(models.Users, {
        foreignKey: 'added_by',
        as: 'addedBy'
    });
    models.VisitorVisit.belongsTo(models.Users, {
        foreignKey: 'added_by',
        as: 'addedBy'
    });
    models.Visitor.hasMany(models.VisitorVisit, {
        foreignKey: 'visitor_id',
        as: 'visits'
    });
    models.VisitorVisit.belongsTo(models.Visitor, {
        foreignKey: 'visitor_id',
        as: 'visitor'
    });


    // Initialize models
    models.FeedbackForms = FeedbackFormsModel(sequelize);
    models.FeedbackCategory = FeedbackCategoryModel(sequelize);
    models.FeedbackQuestions = FeedbackQuestionsModel(sequelize);
    models.FeedbackOptions = FeedbackOptionsModel(sequelize);
    models.FeedbackQueAssignmentSettings =
        FeedbackQueAssignmentSettingsModel(sequelize);
    models.FeedbackSubmissions = FeedbackSubmissionsModel(sequelize);
    models.FeedbackAnswers = FeedbackAnswersModel(sequelize);
    models.FeedbackAnswerOptions = FeedbackAnswerOptionsModel(sequelize);

    // Form relationships
    models.FeedbackForms.hasMany(
        models.FeedbackQueAssignmentSettings,
        { foreignKey: 'form_id', as: 'assignments' }
    );

    models.FeedbackQueAssignmentSettings.belongsTo(
        models.FeedbackForms,
        { foreignKey: 'form_id', as: 'form' }
    );

    models.FeedbackForms.hasMany(
        models.FeedbackSubmissions,
        { foreignKey: 'form_id', as: 'submissions' }
    );

    models.FeedbackSubmissions.belongsTo(
        models.FeedbackForms,
        { foreignKey: 'form_id', as: 'form' }
    );

    // Category and question relationships
    models.FeedbackCategory.hasMany(
        models.FeedbackQuestions,
        { foreignKey: 'category_id', as: 'questions' }
    );

    models.FeedbackQuestions.belongsTo(
        models.FeedbackCategory,
        { foreignKey: 'category_id', as: 'category' }
    );

    // Question and option relationships
    models.FeedbackQuestions.hasMany(
        models.FeedbackOptions,
        { foreignKey: 'que_id', as: 'options' }
    );

    models.FeedbackOptions.belongsTo(
        models.FeedbackQuestions,
        { foreignKey: 'que_id', as: 'question' }
    );

    // Assignment and submission relationships
    models.FeedbackQueAssignmentSettings.hasMany(
        models.FeedbackSubmissions,
        { foreignKey: 'setting_id', as: 'submissions' }
    );

    models.FeedbackSubmissions.belongsTo(
        models.FeedbackQueAssignmentSettings,
        { foreignKey: 'setting_id', as: 'assignment' }
    );

    // Submission and answer relationships
    models.FeedbackSubmissions.hasMany(
        models.FeedbackAnswers,
        { foreignKey: 'submission_id', as: 'answers' }
    );

    models.FeedbackAnswers.belongsTo(
        models.FeedbackSubmissions,
        { foreignKey: 'submission_id', as: 'submission' }
    );

    // Question and answer relationships
    models.FeedbackQuestions.hasMany(
        models.FeedbackAnswers,
        { foreignKey: 'question_id', as: 'answers' }
    );

    models.FeedbackAnswers.belongsTo(
        models.FeedbackQuestions,
        { foreignKey: 'question_id', as: 'question' }
    );

    // Answer and selected-option relationships
    models.FeedbackAnswers.hasMany(
        models.FeedbackAnswerOptions,
        { foreignKey: 'answer_id', as: 'selectedOptions' }
    );

    models.FeedbackAnswerOptions.belongsTo(
        models.FeedbackAnswers,
        { foreignKey: 'answer_id', as: 'answer' }
    );

    models.FeedbackOptions.hasMany(
        models.FeedbackAnswerOptions,
        { foreignKey: 'option_id', as: 'selections' }
    );

    models.FeedbackAnswerOptions.belongsTo(
        models.FeedbackOptions,
        { foreignKey: 'option_id', as: 'option' }
    );

    
    modelCache.set(sequelize, models);
    return models;
}

// default DB connection (no academic year switching)
export const defaultDB = initModels(getDB());
