import { Op, Sequelize,QueryTypes } from 'sequelize';
import { initModels } from '../../models/index.js';

export async function listAcademicYears(sequelize) {
  const { AcademicYear } = initModels(sequelize);
  return await AcademicYear.findAll({
    order: [['id', 'DESC']],
    attributes: ['id', ['academic_year_name', 'year']],
  });
}

export async function getColumnValue(sequelize, tableName, targetColumn, whereColumn, whereValue) {
  const [result] = await sequelize.query(
    `SELECT ?? AS value FROM ?? WHERE ?? = ? LIMIT 1`,
    {
      replacements: [targetColumn, tableName, whereColumn, whereValue],
      type: Sequelize.QueryTypes.SELECT,
    }
  );
  return result?.value || null;
}

export async function getAllSubjectIds(
    sequelize,
    studentId,
    registerId,
    classIds = []
) {
    const models = initModels(sequelize);

    const {
        Student,
        TempStudentSubjectDetails,
        SubToStudentMaster,
        AssignClassCompulsarySubject
    } = models;

    const requiredModels = {
        Student,
        TempStudentSubjectDetails,
        SubToStudentMaster,
        AssignClassCompulsarySubject
    };

    const missingModels = Object.entries(requiredModels)
        .filter(([, model]) => !model)
        .map(([name]) => name);

    if (missingModels.length > 0) {
        console.error(
            "getAllSubjectIds: Missing Sequelize models:",
            missingModels
        );

        console.error(
            "Available Sequelize models:",
            Object.keys(models)
        );

        throw new Error(
            `Required dashboard models are not registered: ${missingModels.join(", ")}. ` +
            "Check backend/models/index.js."
        );
    }

    const subjectIds = [];

    // Check whether the student is a permanent student.
    const permanentStudent = await Student.findOne({
        where: {
            id: studentId,
            regi_id: registerId
        },
        attributes: ["id"],
        raw: true
    });

    const subjectTableModel = permanentStudent
        ? SubToStudentMaster
        : TempStudentSubjectDetails;

    // Fetch optional and compulsory subject assignments.
    const assignedSubjects = await subjectTableModel.findAll({
        where: {
            std_id: studentId
        },
        attributes: [
            "opt_sub_ids",
            "comp_sub_ids"
        ],
        raw: true
    });

    for (const assignment of assignedSubjects) {
        const optionalIds = String(
            assignment.opt_sub_ids ?? ""
        );

        const compulsoryIds = String(
            assignment.comp_sub_ids ?? ""
        );

        subjectIds.push(
            ...optionalIds
                .split(",")
                .map(id => id.trim())
                .filter(Boolean)
        );

        subjectIds.push(
            ...compulsoryIds
                .split(",")
                .map(id => id.trim())
                .filter(Boolean)
        );
    }

    // Fetch compulsory subjects assigned to the student's class.
    const validClassIds = (Array.isArray(classIds) ? classIds : [])
        .filter(id => id !== null && id !== undefined && id !== "");

    if (validClassIds.length > 0) {
        const compSubjectsRow =
            await AssignClassCompulsarySubject.findOne({
                where: {
                    class_id: {
                        [Op.in]: validClassIds
                    }
                },
                attributes: [
                    [
                        Sequelize.fn(
                            "GROUP_CONCAT",
                            Sequelize.col("compulsary_subject_ids")
                        ),
                        "compulsary_subject_ids"
                    ]
                ],
                raw: true
            });

        if (compSubjectsRow?.compulsary_subject_ids) {
            subjectIds.push(
                ...String(
                    compSubjectsRow.compulsary_subject_ids
                )
                    .split(",")
                    .map(id => id.trim())
                    .filter(Boolean)
            );
        }
    }

    // Return unique subject IDs as strings.
    return [
        ...new Set(
            subjectIds
                .map(id => String(id).trim())
                .filter(Boolean)
        )
    ];
}

export async function getStudentNotificationCount(sequelize, classId, classDiv) {
  const { Communication, Users } = initModels(sequelize);
  return await Communication.count({
    where: {
      class: classId,
      [Op.or]: [
        { division: { [Op.like]: `%${classDiv}%` } },
        { division: null },
        { division: '' },
      ],
    },
    include: [{ model: Users, required: true, attributes: [] }],
  });
}
export async function getStudentDiaryCount(sequelize, classId, regiId, studentId, divId, subjectId = '') {
  const { Diary, Users, Subject } = initModels(sequelize);

  const subjectIdsArr = await getAllSubjectIds(sequelize, studentId, regiId, [classId]);
  if (subjectIdsArr.length === 0) return 0;

  const classDivStr = `${classId}-${divId}`;
  const whereConditions = {
    class: classId,
    [Op.or]: [
      { division: { [Op.like]: `%${classDivStr}%` } },
      { division: null },
      { division: '' },
    ],
  };
  whereConditions.subject_id = subjectId && subjectId !== 'All'
    ? subjectId
    : { [Op.in]: subjectIdsArr };

  return await Diary.count({
    where: whereConditions,
    include: [
      { model: Users, required: true, attributes: [] },
      { model: Subject, required: true, attributes: [] },
    ],
  });
}

export async function getStudentTimeTableCount(sequelize, classId, divId) {
  const { TimeTable } = initModels(sequelize);
  return await TimeTable.count({ where: { class_id: classId, division_id: divId } });
}

export async function getStudentAssignmentCount(sequelize, classId, divId, regiId, studentId, subjectId = '') {
  
  const { Assignment, Users, Subject } = initModels(sequelize);
  const subjectIdsArr = await getAllSubjectIds(sequelize, studentId, regiId, [classId]);
  if (subjectIdsArr.length === 0) return 0;

  const whereConditions = {
    class_id: classId,
    [Op.or]: [
      { division_id: { [Op.like]: `${divId}` } },
      { division_id: null },
      { division_id: '' },
    ],
  };
  whereConditions.subject_id = subjectId && subjectId !== 'All'
    ? subjectId
    : { [Op.in]: subjectIdsArr };

  return await Assignment.count({
    where: whereConditions,
    include: [
      { model: Users, required: true, attributes: [] },
      { model: Subject, required: true, attributes: [] },
    ],
  });
}

export async function getStudentNotesCount(sequelize, classId, divId, regiId, studentId, subjectId = '') {
  const { Note, Users, Subject } = initModels(sequelize);
  const subjectIdsArr = await getAllSubjectIds(sequelize, studentId, regiId, [classId]);
  if (subjectIdsArr.length === 0) return 0;

  const whereConditions = {
    class_id: classId,
    [Op.or]: [
      { division_id: { [Op.like]: `${divId}` } },
      { division_id: null },
      { division_id: '' },
    ],
  };
  whereConditions.subject_id = subjectId && subjectId !== 'All'
    ? subjectId
    : { [Op.in]: subjectIdsArr };

  return await Note.count({
    where: whereConditions,
    include: [
      { model: Users, required: true, attributes: [] },
      { model: Subject, required: true, attributes: [] },
    ],
  });
} 

export async function findStudentDashboardCouts(sequelize, classId, divId, regiId, studentId, classDiv) {
  const subjectIdsArr = await getAllSubjectIds(sequelize, studentId, regiId, [classId]);
  const subjectIdsStr = (subjectIdsArr && subjectIdsArr.length) ? subjectIdsArr.join(",") : "0";

  const [results] = await sequelize.query(`
    SELECT
      -- Notifications
      (SELECT COUNT(*)
        FROM tbl_communication c
        JOIN tbl_users u ON u.id = c.added_by
        WHERE c.class = :class_id
          AND (c.division LIKE :classDivStr OR c.division IS NULL OR c.division = '')
      ) AS notification_total,

      -- Diary
      (SELECT COUNT(*)
        FROM tbl_diary d
        JOIN tbl_users u ON u.id = d.added_by
        JOIN tbl_subject s ON s.id = d.subject_id
        WHERE d.class = :class_id
          AND (d.division LIKE :classDivStr OR d.division IS NULL OR d.division = '')
          AND d.subject_id IN (${subjectIdsStr})
      ) AS diary_total,

      -- Timetable
      (SELECT COUNT(*)
        FROM tbl_time_table t
        WHERE t.class_id = :class_id
          AND t.division_id = :division
      ) AS timetable_total,

      -- Assignments
      (SELECT COUNT(*)
        FROM tbl_assignment a
        JOIN tbl_users u ON u.id = a.added_by
        JOIN tbl_subject s ON s.id = a.subject_id
        WHERE a.class_id = :class_id
          AND (a.division_id = :division OR a.division_id IS NULL OR a.division_id = '')
          AND a.subject_id IN (${subjectIdsStr})
      ) AS assignment_total,

      -- Notes
      (SELECT COUNT(*)
        FROM tbl_note n
        JOIN tbl_users u ON u.id = n.added_by
        JOIN tbl_subject s ON s.id = n.subject_id
        WHERE n.class_id = :class_id
          AND (n.division_id = :division OR n.division_id IS NULL OR n.division_id = '')
          AND n.subject_id IN (${subjectIdsStr})
      ) AS notes_total
  `, {
    replacements: {
      class_id: classId,
      division: divId,
      classDivStr: `%${classDiv}%`
    },
    type: sequelize.QueryTypes.SELECT,
    //logging: console.log
  });

  return results;  // return single row object
}

export async function findSwitchStudent(sequelize, { email, password, mobile_no } ) {
    const rows = await sequelize.query(
    `
    SELECT s.student_first_name, s.student_last_name, s.regi_id, c.class
    FROM tbl_student_personal_info AS s
    INNER JOIN tbl_classes AS c ON c.id = s.course_applied
    WHERE s.password = :password
      AND (s.mobile_no = :mobile_no OR s.email LIKE :email)
    UNION ALL
    SELECT t.student_first_name, t.student_last_name, t.regi_id, c.class
    FROM tbl_temp_personal_info AS t
    INNER JOIN tbl_classes AS c ON c.id = t.course_applied
    WHERE t.password = :password
      AND t.registration_flag = 1
      AND t.form_steps_flag >= 7
      AND (t.mobile_no = :mobile_no OR t.email LIKE :email)
    `,
    {
      replacements: {
        password,
        mobile_no,
        email: `%${email}%`
      },
      type: QueryTypes.SELECT
    }
  );

  return rows; 
} 