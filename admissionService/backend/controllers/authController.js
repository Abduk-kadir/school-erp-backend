import { getDB } from '../config/db.js';
import {
  findPermanentStudent,
  findTempStudent,
  findMultipleStudentEntries,
  findAnyStudent,
  findTeacher,
  findRoleById
} from '../services/student/authService.js';

export const login = async (req, res) => {
  try {
    const { username, password, academic_year, loginas, regi_id } = req.body;
    if (!username || !password || !academic_year || !loginas) {
      return res.status(400).json({ message: 'Missing credentials' });
    }

    // Get dynamic DB instance
    const sequelize = getDB(academic_year);

    if (loginas === 'Student') {
      // One call to check both permanent & temp
      const studentMatches = await findAnyStudent(sequelize, { username, password, regi_id });

      if (studentMatches.length === 1) {
        const student = studentMatches[0];
        const source = student.is_temp ? 'temp' : 'permanent';
        const sessionData = {
          type: 'student',
          source,
          user: {
            name: student.student_first_name,
            email: student.email,
            regi_id: student.regi_id,
            student_id: student.id,
            class_id: student.class_id,
            division: student.division,
            academic_year_id: academic_year,
            logged_in: true,
            form_steps_flag: student.form_steps_flag || (source === 'permanent' ? 7 : 0),
            is_from: source,
            base_url: process.env.BASE_URL || 'http://localhost:3000'
          },
          academic_year
        };
        
        await createLoginSession(req, sessionData);

        return res.json({
          status: "ok",
          type: "student",
          source,
          user: student,
        });
      }

      if (studentMatches.length > 1) {
        return res.json({ status: 'choose', options: studentMatches });
      }

      return res.status(401).json({ message: 'Invalid student login' });
    }

    if (loginas === 'Teacher') {
      const rows = await findTeacher(sequelize, { username, password });
      if (rows.length > 0) {
        const user = rows[0];
        const staff_role = await findRoleById(sequelize, user.role);

        const sessionData = {
          type: 'teacher',
          user: {
            email: user.email,
            name: `${user.first_name} ${user.last_name}`,
            user_id: user.id,
            old_last_login: user.last_login,
            role: user.role,
            role_name: staff_role ? staff_role.role : null,
            last_check: Math.floor(Date.now() / 1000),
            academic_year_id: academic_year,
            base_url: process.env.BASE_URL || 'http://localhost:3000'
          },
          academic_year
        };
        
        await createLoginSession(req, sessionData);

        return res.json({
          status: "ok",
          type: "teacher",
          user,
        });
      }
      return res.status(401).json({ message: 'Invalid teacher login' });
    }

    return res.status(400).json({ message: 'Invalid login type' });
  } catch (error) {
    console.error(error.message, error.stack);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

//login function using the model
/*export const login_1 = async (req, res) => {
  try {
    const { username, password, academic_year, loginas, regi_id } = req.body;
    if (!username || !password || !academic_year || !loginas)
      return res.status(400).json({ message: 'Missing credentials' });

    // Get dynamic sequelize instance
    const sequelize = getDB(academic_year);

    if (loginas === 'Student') {
      const permRows = await findPermanentStudent(sequelize, { username, password, regi_id });
      const tempRows = await findTempStudent(sequelize, { username, password, regi_id });

      if (permRows.length === 1 && tempRows.length === 0) {
        const student = permRows[0];
        req.session.user = {
          type: 'student',
          source: 'permanent',
          user: {
            name: student.student_first_name,
            email: student.email,
            regi_id: student.regi_id,
            class_id: student.course_applied,
            division: student.division,
            student_id: student.id,
            academic_year_id: academic_year,
            logged_in: true,
            form_steps_flag: 7,
            is_from: 'permanent',
            base_url: process.env.BASE_URL || 'http://localhost:3000'
          },
          academic_year
        };
        return res.json({ status: 'ok', type: 'student', source: 'permanent', user: student });
      }

      if (tempRows.length === 1 && permRows.length === 0) {
        const student = tempRows[0];
        req.session.user = {
          type: 'student',
          source: 'temp',
          user: {
            name: student.student_first_name,
            email: student.email,
            regi_id: student.regi_id,
            student_id: student.id,
            class_id: student.course_applied,
            division: student.division,
            academic_year_id: academic_year,
            logged_in: true,
            form_steps_flag: student.form_steps_flag || 0,
            is_from: 'temp',
            base_url: process.env.BASE_URL || 'http://localhost:3000'
          },
          academic_year
        };
        return res.json({ status: 'ok', type: 'student', source: 'temp', user: student });
      }

      const studentSet = await findMultipleStudentEntries(sequelize, { username, password });

      if (studentSet.length > 0)
        return res.json({ status: 'choose', options: studentSet });

      return res.status(401).json({ message: 'Invalid student login' });
    }

    if (loginas === 'Teacher') {
      const rows = await findTeacher(sequelize, { username, password });
      if (rows.length > 0) {
        const user = rows[0];
        const staff_role = await findRoleById(sequelize, user.role);

        req.session.user = {
          type: 'teacher',
          user: {
            email: user.email,
            name: `${user.first_name} ${user.last_name}`,
            user_id: user.id,
            old_last_login: user.last_login,
            role: user.role,
            role_name: staff_role ? staff_role.role : null,
            last_check: Math.floor(Date.now() / 1000),
            academic_year_id: academic_year,
            base_url: process.env.BASE_URL || 'http://localhost:3000'
          },
          academic_year
        };
        return res.json({ status: 'ok', type: 'teacher', user });
      }
      return res.status(401).json({ message: 'Invalid teacher login' });
    }

    return res.status(400).json({ message: 'Invalid login type' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};*/
export const checkSession = (req, res) => {
  const sessionUser = req.session?.user;

  if (!sessionUser) {
    return res.status(401).json({
      status: "error",
      message: "Session expired or not logged in",
    });
  }

  return res.json({
    status: "ok",
    type: sessionUser.type,
    user: sessionUser.user,
    source: sessionUser.source || null,
    academic_year: sessionUser.academic_year,
  });
};

const createLoginSession = (req, sessionData) => {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) {
        return reject(err);
      }

      req.session.user = sessionData;

      req.session.save((err) => {
        if (err) {
          return reject(err);
        }

        resolve();
      });
    });
  });
};