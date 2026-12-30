import { Op, fn, col, where } from 'sequelize';
import { getDB } from '../../config/db.js';
import { initModels } from '../../models/index.js';

import {
  getMonthlyAttendance,
  getTodaysAttendance,
  getStudentNotificationService,
  getStudentDiaryService,
  getStudentTimeTableService,
  getStudentAssignmentService,
  getStudentNotesService
} from '../../services/student/SubPagesService.js';

import { getAllSubjectIds } from '../../services/student/DashboardService.js';

export const listEvents = async (req,res) => {
  try {
    const academic_year_id = req.session.user.user.academic_year_id;
    const class_id = req.session.user.user.class_id;

    const db = getDB(academic_year_id);
    const { EventMaster } = initModels(db);

    const events = await EventMaster.findAll({
      where: { class_id },
      order: [['date', 'DESC']],
      attributes: ['id', 'date', 'time', 'event_name']
    });
    return res.json(events);
  }catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const listHolidays = async (req,res) => {
  try {
    const academic_year_id = req.session.user.user.academic_year_id;
    const class_id = req.session.user.user.class_id;

    const db = getDB(academic_year_id);
    const { Holiday } = initModels(db);

    // safer FIND_IN_SET using fn/col/where
    const holidays = await Holiday.findAll({
      where: where(fn('FIND_IN_SET', String(class_id), col('class_id')), { [Op.gt]: 0 }),
      order: [['date', 'DESC']],
      attributes: ['id', 'remark', 'date'],
    });
    return res.json(holidays);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const getAboutInstituteDetails = async (req, res) => {
  try {
    const academic_year_id = req.session.user.user.academic_year_id;
    const db = getDB(academic_year_id);
    const { Page } = initModels(db);

    const pages = await Page.findAll({
      where: { link: 'about-school' },
      order: [['id', 'DESC']],
      attributes: ['id', 'images', 'title', 'content']
    });
    return res.json(pages);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const getEmergencyContactDetails = async (req, res) => {
  try {
    const academic_year_id = req.session.user.user.academic_year_id;
    const class_id = req.session.user.user.class_id;

    const db = getDB(academic_year_id);
    const { BatchTime } = initModels(db);

    const contact = await BatchTime.findOne({
      where: where(fn('FIND_IN_SET', String(class_id), col('class_id')), { [Op.gt]: 0 }),
      attributes: ['id', 'contact_person_name', 'contact_number']
    });

    return res.json(contact);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const studentMonthlyAttendance = async (req, res) => {
  try {
    const { month, year } = req.query;
    const { regi_id, academic_year_id } = req.session?.user?.user;
    const sequelize = await getDB(academic_year_id);
    const db = { models: initModels(sequelize) };
    const rows = await getMonthlyAttendance(db, regi_id, month, year);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
};

export const studentTodaysAttendance = async (req, res) => {
  try {
    const { regi_id, academic_year_id } = req.session?.user?.user;
    if (!regi_id) return res.status(400).json({ error: 'Missing regi_id' });
    const today = new Date().toISOString().slice(0, 10);
    const sequelize = await getDB(academic_year_id);
    const db = { models: initModels(sequelize) };
    const result = await getTodaysAttendance(db, regi_id, today);
    res.json(result || {});
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
};

export const getStudentNotification = async (req, res) => {
  try {
    const { academic_year_id, class_id, division } = req.session?.user?.user;
    const classDiv = `${class_id}-${division}`;
    const offset = parseInt(req.query.offset) || 0;
    const limit = 10;
    const sequelize = await getDB(academic_year_id);
    const db = { models: initModels(sequelize) };
    const rows = await getStudentNotificationService(db, class_id, classDiv, offset, limit);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const getStudentDiary = async (req, res) => {
  try {
    const { regi_id, student_id, academic_year_id, class_id, division } = req.session?.user?.user;
    const subject_id = req.query.subject_id || '';
    const offset = parseInt(req.query.offset) || 0;
    const limit = 10;
    const sequelize = await getDB(academic_year_id);
    const db = { models: initModels(sequelize) };
    const subjectIdsArr = await getAllSubjectIds(sequelize, student_id, regi_id, [class_id]);
    if (subjectIdsArr.length === 0) return res.json({ success: true, data: [] });
    const classDiv = `${class_id}-${division}`;
    const rows = await getStudentDiaryService(db, class_id, classDiv, subject_id, subjectIdsArr, offset, limit);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const getStudentTimeTable = async (req, res) => {
  try {
    const { academic_year_id, class_id, division } = req.session?.user?.user;
    const offset = parseInt(req.query.offset) || 0;
    const limit = 10;
    const sequelize = await getDB(academic_year_id);
    const db = { models: initModels(sequelize) };
    const rows = await getStudentTimeTableService(db, class_id, division, offset, limit);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const getStudentAssigment = async (req, res) => {
  try {
    const { regi_id, student_id, academic_year_id, class_id } = req.session?.user?.user;
    const subject_id = req.query.subject_id || '';
    const offset = parseInt(req.query.offset) || 0;
    const limit = 10;
    const sequelize = await getDB(academic_year_id);
    const db = { models: initModels(sequelize) };
    const subjectIdsArr = await getAllSubjectIds(sequelize, student_id, regi_id, [class_id]);
    if (subjectIdsArr.length === 0) return res.json({ success: true, data: [] });
    const rows = await getStudentAssignmentService(db, class_id, subject_id, subjectIdsArr, offset, limit);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const getStudentNotes = async (req, res) => {
  try {
    const { regi_id, student_id, academic_year_id, class_id } = req.session?.user?.user;
    const subject_id = req.query.subject_id || '';
    const offset = parseInt(req.query.offset) || 0;
    const limit = 10;
    const sequelize = await getDB(academic_year_id);
    const db = { models: initModels(sequelize) };
    const subjectIdsArr = await getAllSubjectIds(sequelize, student_id, regi_id, [class_id]);
    if (subjectIdsArr.length === 0) return res.json({ success: true, data: [] });
    const rows = await getStudentNotesService(db, class_id, subject_id, subjectIdsArr, offset, limit);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};