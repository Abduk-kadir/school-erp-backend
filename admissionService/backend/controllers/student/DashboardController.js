import { Op, fn, col, where } from 'sequelize';
import { getDB } from '../../config/db.js';
import { initModels } from '../../models/index.js';
import {
  getAllSubjectIds,
  getStudentNotificationCount,
  getStudentDiaryCount,
  getStudentTimeTableCount,
  getStudentAssignmentCount,
  getStudentNotesCount,
  findSwitchStudent,
  //findStudentDashboardCouts
} from '../../services/student/DashboardService.js';

const ensureSessionUser = (req) => {
  if (!req?.session?.user?.user) {
    const err = new Error('Session expired or user not logged in');
    err.status = 401;
    throw err;
  }
};

export const studentDashboardInfo = async (req, res, next) => {
  try {
    ensureSessionUser(req);

    const sessionUser = req.session.user.user;
    const academic_year_id = sessionUser.academic_year_id;
    const student_id = sessionUser.student_id;
    const source = req.session.user.source;

    const db = getDB(academic_year_id);

    const {
      Student,
      TempStudent,
      AcademicYear,
      Class,
      Division
    } = initModels(db);

    const StudentModel = source === "temp" ? TempStudent : Student;

    if (!StudentModel || !AcademicYear || !Class || !Division) {
      throw new Error(
        "Student, AcademicYear, Class, or Division model is not registered in initModels()."
      );
    }

    // Fetch student without joins.
    const student = await StudentModel.findOne({
      where: { id: student_id },
      attributes: [
        "student_first_name",
        "student_father_name",
        "student_last_name",
        "roll_no",
        "photo",
        "regi_id",
        "course_applied",
        "division",
        "address",
        "mobile_no",
        "blood_group",
        "date_of_birth",
        "rfid"
      ],
      raw: true
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found"
      });
    }

    // Fetch class and division independently.
    const [classRecord, divisionRecord, academicYear] =
      await Promise.all([
        student.course_applied
          ? Class.findOne({
              where: { id: student.course_applied },
              attributes: ["class"],
              raw: true
            })
          : null,

        student.division
          ? Division.findOne({
              where: { id: student.division },
              attributes: ["division"],
              raw: true
            })
          : null,

        AcademicYear.findOne({
          where: { status: "active" },
          attributes: ["academic_year_name"],
          raw: true
        })
      ]);

    return res.json({
      student_first_name: student.student_first_name,
      student_father_name: student.student_father_name,
      student_last_name: student.student_last_name,
      roll_no: student.roll_no,
      photo: student.photo,
      regi_id: student.regi_id,
      course_applied: student.course_applied,
      division: student.division,
      address: student.address,
      mobile_no: student.mobile_no,
      blood_group: student.blood_group,
      date_of_birth: student.date_of_birth,
      rfid: student.rfid,
      //...student,
      academic_year: academicYear?.academic_year_name || null,
      class_name: classRecord?.class || null,
      division_name: divisionRecord?.division || null
    });

  } catch (err) {
    next(err);
  }
};

export const studentDashboardInfoOld = async (req, res, next) => {
  try {
    ensureSessionUser(req);
    const academic_year_id = req.session.user.user.academic_year_id;
    const db = getDB(academic_year_id);

    const student_id = req.session.user.user.student_id;
    const source = req.session.user.source;

    const { Student, TempStudent, AcademicYear, Class, Division } = initModels(db);
    const StudentModel = source === 'temp' ? TempStudent : Student;

    //const student = await StudentModel.findOne({ where: { id: student_id } });

    const student = await StudentModel.findOne({
      where: { id: student_id },
      attributes: [
        'student_first_name', 'student_father_name', 'student_last_name', 'roll_no',
        'photo', 'regi_id', 'course_applied', 'division', 'address', 'mobile_no',
        'blood_group', 'date_of_birth', 'rfid'
      ],
      include: [
        //{ model: AcademicYear, attributes: ['academic_year_name'] },
        { model: Class, attributes: ['class'], required: false, on: { id: db.col('Student.course_applied') } },
        { model: Division, attributes: ['division'], required: false, on: { id: db.col('Student.division') } }
      ]
    });

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const [academicYear] = await Promise.all([
      AcademicYear.findOne({ where: { status: 'active' }, attributes: ['academic_year_name'] }),
    ]);

    return res.json({
      student_first_name: student.student_first_name,
      student_father_name: student.student_father_name,
      student_last_name: student.student_last_name,
      roll_no: student.roll_no,
      photo: student.photo,
      regi_id: student.regi_id,
      course_applied: student.course_applied,
      division: student.division,
      address: student.address,
      mobile_no: student.mobile_no,
      blood_group: student.blood_group,
      date_of_birth: student.date_of_birth,
      rfid: student.rfid,
      academic_year: academicYear?.academic_year_name || null,
      class_name: student?.Class?.class || null,
      division_name: student?.Division?.division || null,
    });
  } catch (err) {
    next(err);
  }
};

export const getStudentSubjectList = async (req, res) => {
  ensureSessionUser(req);
  const regi_id = req.session.user.user.regi_id;
  const student_id = req.session.user.user.student_id;
  const academic_year_id = req.session.user.user.academic_year_id;
  const class_id = req.session.user.user.class_id;

  const db = getDB(academic_year_id);
  const { Subject } = initModels(db);

  const subjectIdsArr = await getAllSubjectIds(db, student_id, regi_id, [class_id]);
  if (!subjectIdsArr || subjectIdsArr.length === 0) return [];

  try {
    const rows = await Subject.findAll({
      where: { id: { [Op.in]: subjectIdsArr } },
      attributes: ['id', 'subject_name']
    });
    return res.json(rows);
  }
  catch (err) {
    console.error(err);
    return res.status(500).send('Server error');
  }
};

export const getSwitchStudentList = async (req, res) => {
  try {
    ensureSessionUser(req);
    const regi_id = req.session.user.user.regi_id;
    const academic_year_id = req.session.user.user.academic_year_id;
    const email = req.session.user.user.email || '';
    const source = req.session.user.source;

    const db = getDB(academic_year_id);
    const { Student, TempStudent, Class } = initModels(db);

    const tableModel = source === 'temp' ? TempStudent : Student;
    const studentData = await tableModel.findOne({ where: { regi_id }, attributes: ['mobile_no', 'password'] });

    if (!studentData) {
      const err = new Error('Student credentials not found');
      err.status = 404;
      throw err;
    }

    /*const [students1, students2] = await Promise.all([
      Student.findAll({
        where: {
          password: studentData.password,
          [Op.or]: [
            { mobile_no: studentData.mobile_no },
            { email: { [Op.like]: `%${email}%` } }
          ]
        },
        include: [{ model: Class, attributes: ['class'] }],
        attributes: ['student_first_name', 'student_last_name', 'regi_id'],
        raw: true,
        nest: true,
      }),
      TempStudent.findAll({
        where: {
          password: studentData.password,
          registration_flag: 1,
          form_steps_flag: { [Op.gte]: 7 },
          [Op.or]: [
            { mobile_no: studentData.mobile_no },
            { email: { [Op.like]: `%${email}%` } }
          ]
        },
        include: [{ model: Class, attributes: ['class'] }],
        attributes: ['student_first_name', 'student_last_name', 'regi_id'],
        raw: true,
        nest: true,
      }),
    ]);*/

    const students = await findSwitchStudent(db, { email, password: studentData.password, mobile_no:studentData.mobile_no });

    return res.json({ success: true, students: students });
    
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const switchStudent = async (req, res) => {
  try {
    ensureSessionUser(req);
    const academic_year_id = req.session.user.user.academic_year_id;
    const source = req.session.user.source;

    const { switch_regi_id } = req.body;
    if (!switch_regi_id) {
      const err = new Error('Missing data: switch_regi_id');
      err.status = 400;
      throw err;
    }

    const db = getDB(academic_year_id);
    const { Student, TempStudent, AcademicYear } = initModels(db);
    const StudentModel = source === 'temp' ? TempStudent : Student;

    const student = await StudentModel.findOne({ where: { regi_id: switch_regi_id } });
    if (!student) {
      const err = new Error('Student not found');
      err.status = 404;
      throw err;
    }

    const academic = await AcademicYear.findOne({ where: { status: 'active' } });
    if (!academic) {
      const err = new Error('Active academic year not found');
      err.status = 404;
      throw err;
    }

    // clear session server-side (client should use returned credentials to log in)
    req.session.destroy(() => {});

    return res.status(200).json({
      username: student.email || student.mobile_no || '',
      password: student.password,
      regi_id: student.regi_id,
      academic_year: academic.id,
      loginas: 'Student'
    });

  } catch (err) {
    console.error('Error switching student:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const getDashboardDetails = async (req, res) => {
  try {
    ensureSessionUser(req);
    console.log(req.session);
    const regi_id = req.session.user.user.regi_id;
    const student_id = req.session.user.user.student_id;
    const academic_year_id = req.session.user.user.academic_year_id;
    const class_id = req.session.user.user.class_id;
    const division = req.session.user.user.division;

    const db = getDB(academic_year_id);
    const classDiv = `${class_id}-${division}`;

    const [
      notification_total,
      diary_total,
      timetable_total,
      assignment_total,
      notes_total
    ] = await Promise.all([
      getStudentNotificationCount(db, class_id, classDiv),
      getStudentDiaryCount(db, class_id, regi_id, student_id, division),
      getStudentTimeTableCount(db, class_id, division),
      getStudentAssignmentCount(db, class_id, division, regi_id, student_id),
      getStudentNotesCount(db, class_id, division, regi_id, student_id)
    ]);

    //const rows = findStudentDashboardCouts(db, class_id, division, regi_id, student_id, classDiv);
    return res.status(200).json(
      { 
        notification_total:notification_total,
        diary_total:diary_total,
        timetable_total:timetable_total, 
        assignment_total:assignment_total, 
        notes_total:notes_total, 
      }
    );
  } catch (err) {
    console.error(err);
    return res.status(500).json({ 
      message: err.message, // send exact message for debugging
      stack: err.stack      // optional for dev
    });
    //return res.status(500).json({ message: 'Server error' });
  }
};
