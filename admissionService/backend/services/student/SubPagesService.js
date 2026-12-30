import { Op, fn, col, literal } from 'sequelize';

// Monthly Attendance
export const getMonthlyAttendance = (db, regi_id, month, year) => {
  const { Attendance } = db.models;
  return Attendance.findAll({
    attributes: [
      [fn('DATE_FORMAT', col('DateOfTransaction'), '%Y-%m-%d'), 'date'],
      [fn('MIN', col('DateOfTransaction')), 'in_time'],
      [fn('MAX', col('DateOfTransaction')), 'out_time']
    ],
    where: {
      regi_id,
      [Op.and]: [
        literal(`MONTH(DateOfTransaction) = ${month}`),
        literal(`YEAR(DateOfTransaction) = ${year}`)
      ]
    },
    group: ['date'],
    order: [['DateOfTransaction', 'ASC']]
  });
};

// Today's Attendance
export const getTodaysAttendance = (db, regi_id, today) => {
  const { Attendance } = db.models;
  return Attendance.findOne({
    attributes: [
      [fn('MIN', col('DateOfTransaction')), 'in_time'],
      [fn('MAX', col('DateOfTransaction')), 'out_time']
    ],
    where: literal(`regi_id = ${regi_id} AND DATE(DateOfTransaction) = '${today}'`)
  });
};

// Student Notifications
export const getStudentNotificationService = (db, classId, classDiv, offset, limit) => {
  const { Communication, Users } = db.models;
  return Communication.findAll({
    attributes: ['message', 'added_date', 'image', 'added_by', 'class'],
    include: [{ model: Users, attributes: ['first_name', 'last_name'] }],
    where: {
      class: classId,
      [Op.or]: [
        { division: { [Op.like]: `%${classDiv}%` } },
        { division: null },
        { division: '' }
      ]
    },
    order: [['added_date', 'DESC']],
    offset,
    limit
  });
};

// Diary
export const getStudentDiaryService = (db, classId, classDiv, subject_id, subjectIdsArr, offset, limit) => {
  const { Diary, Users, Subject } = db.models;
  const where = {
    class: classId,
    [Op.or]: [
      { division: { [Op.like]: `%${classDiv}%` } },
      { division: null },
      { division: '' }
    ]
  };
  if (subject_id && subject_id !== 'All') {
    where.subject_id = subject_id;
  } else {
    where.subject_id = { [Op.in]: subjectIdsArr };
  }

  return Diary.findAll({
    attributes: ['message', 'added_date', 'image', 'added_by'],
    include: [
      { model: Users, attributes: ['first_name', 'last_name'] },
      { model: Subject, attributes: ['subject_name'] }
    ],
    where,
    order: [['added_date', 'DESC']],
    offset,
    limit
  });
};

// Time Table
export const getStudentTimeTableService = (db, classId, divId, offset, limit) => {
  const { TimeTable, Users } = db.models;
  return TimeTable.findAll({
    attributes: ['valid_to', 'valid_from', 'filename', 'actual_filename', 'added_datetime'],
    include: [{ model: Users, attributes: ['first_name', 'last_name'] }],
    where: {
      class_id: classId,
      [Op.or]: [
        { division_id: divId },
        { division_id: null },
        { division_id: '' }
      ]
    },
    order: [['added_datetime', 'DESC']],
    offset,
    limit
  });
};

// Assignment
export const getStudentAssignmentService = (db, classId, subject_id, subjectIdsArr, offset, limit) => {
  const { Assignment, Users, Subject } = db.models;
  const where = { class_id: classId };
  if (subject_id && subject_id !== 'All') {
    where.subject_id = subject_id;
  } else {
    where.subject_id = { [Op.in]: subjectIdsArr };
  }

  return Assignment.findAll({
    attributes: ['submission_date', 'submission_time', 'assignment_title', 'assignment_description', 'assignment_attachment', 'added_datetime'],
    include: [
      { model: Users, attributes: ['first_name', 'last_name'] },
      { model: Subject, attributes: ['subject_name'] }
    ],
    where,
    order: [['added_datetime', 'DESC']],
    offset,
    limit
  });
};

// Notes
export const getStudentNotesService = (db, classId, subject_id, subjectIdsArr, offset, limit) => {
  const { Note, Users, Subject } = db.models;
  const where = { class_id: classId };
  if (subject_id && subject_id !== 'All') {
    where.subject_id = subject_id;
  } else {
    where.subject_id = { [Op.in]: subjectIdsArr };
  }

  return Note.findAll({
    attributes: ['added_datetime', 'filename', 'topic_title'],
    include: [
      { model: Users, attributes: ['first_name', 'last_name'] },
      { model: Subject, attributes: ['subject_name'] }
    ],
    where,
    order: [['added_datetime', 'DESC']],
    offset,
    limit
  });
};
