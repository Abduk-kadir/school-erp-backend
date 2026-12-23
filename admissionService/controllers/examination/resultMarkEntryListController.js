const asyncHandler = require('express-async-handler');
const {
  result_mark_entry_list,
  par_student_personal_information,
  student_mark,
  exam_scheme,
  exam_name,
  class_master,
  term,
  division_master,
  Subject,
  exam_assessment,
  assessment_component,
  assessment_group,
  exam_configure,
  student_head_result,
  student_subject_result,
  working_day_assignment,
  component,
  Program,
  semester,
  grade_scale,
  grade_scale_range,
  sequelize,
} = require('../../models');
const { httpError, toNumberOrNull, toBoolean, getQueryValue } = require('./examHelper');
const { getDataTable } = require('../../helper');
const { buildStudentSubjectResults } = require('../../utils/buildStudentSubject');
const { buildStudentHeadResults } = require('../../utils/buildStudentHead');
const ExcelJS = require('exceljs');
const { where } = require('sequelize');
const {
  generateResultPdf,
  gradewiseResultPdf,
  generateFormativeSummativeTotalGradeResultPdf,
  totalMarkAndGradewiseReport,
  formativeSummativeTotalAndGradewiseReport,
  legalpapersizedReport,
  marksinstituelegalpapersizedreport,
  subjectWiseTopperReport,
} = require('../../utils/examination/resultPdf');


const schemeInclude = [
  { model: exam_name, as: 'examNameInfo', attributes: ['id', 'exam_name'] },
  { model: class_master, as: 'classInfo', attributes: ['id', 'class_name'] },
  { model: term, as: 'termInfo', attributes: ['id', 'term_name'] },
  { model: Program, as: 'programInfo', attributes: ['id', 'program_name'] },
  { model: semester, as: 'semesterInfo', attributes: ['id', 'semester'] },
];


const MARK_STATUSES = ['present', 'absent', 'exempt'];


const entryListInclude = [
  {
    model: exam_scheme,
    as: 'scheme',
    attributes: ['id', 'exam_name_id', 'class_id', 'term_id'],
    include: [
      { model: exam_name, as: 'examNameInfo', attributes: ['id', 'exam_name'] },
      { model: class_master, as: 'classInfo', attributes: ['id', 'class_name'] },
      { model: term, as: 'termInfo', attributes: ['id', 'term_name'] },
    ],
  },
  { model: division_master, as: 'divisionInfo', attributes: ['id', 'division_name'] },
  { model: Subject, as: 'subjectInfo', attributes: ['id', 'value', 'abbreviation_name'] },
];

const marksInclude = {
  model: student_mark,
  as: 'marks',
  separate: true,
  order: [['student_id', 'ASC'], ['exam_assessment_id', 'ASC'], ['assessment_component_id', 'ASC']],
};

const getAssessmentAndComponent = async (exam_scheme_id, subject_id) => {
  let query = `select ea.exam_scheme_id, ea.id as exam_assessment_id,ac.id as assessment_component_id from exam_assessments ea left join assessment_components as ac on ea.id=ac.exam_assessment_id where ea.exam_scheme_id=:exam_scheme_id and ea.subject_id=:subject_id order by ea.sequence, ac.sequence;`
  let result = await sequelize.query(query, { replacements: { exam_scheme_id, subject_id }, type: sequelize.QueryTypes.SELECT })
  return result
}
const getStudents = async (class_id, division_id) => {
  let query = `select id,first_name,last_name,class,division from par_student_personal_informations where class=:class_id and division=:division_id;`
  let result = await sequelize.query(query, { replacements: { class_id, division_id }, type: sequelize.QueryTypes.SELECT })
  return result
}

const markKey = (row) => [row.student_id, row.exam_assessment_id, row.assessment_component_id ?? 0].join('|');

const makePayload = (result_mark_entry_list_id, allassesmentandcomponentData, studentsData) => {
  let payload = []
  for (let student of studentsData) {
    for (let assessment of allassesmentandcomponentData) {
      payload.push({
        result_mark_entry_list_id: result_mark_entry_list_id,
        student_id: student.id,
        exam_assessment_id: assessment.exam_assessment_id,
        assessment_component_id: assessment.assessment_component_id
      })
    }
  }
  return payload
}



const loadColumns = async (exam_scheme_id, subject_id) => {
  const schemeId = exam_scheme_id;
  const subjectId = subject_id;
  const scheme = await exam_scheme.findOne({
    where: { id: schemeId },
    include: schemeInclude,
  });
  const where = { exam_scheme_id: schemeId, subject_id: subjectId };
  const assessments = await exam_assessment.findAll({
    where,
    include: [
      { model: Subject, as: 'subjectInfo', attributes: ['id', 'value', 'abbreviation_name'] },
      { model: component, as: 'componentInfo', attributes: ['id', 'component_name', 'type'] },
      {
        model: assessment_component,
        as: 'components',
        include: [{ model: component, as: 'componentInfo', attributes: ['id', 'component_name', 'type'] }],
      },
      { model: assessment_group, as: 'groupInfo', attributes: ['id', 'group'] },
    ],
    order: [

      ['sequence', 'ASC'],
      [{ model: assessment_component, as: 'components' }, 'sequence', 'ASC'],
    ],
  });
  return assessments

}

const groupKind = (name) => {
  const n = String(name || '').trim().toLowerCase();
  if (n === 'formative') return 'formative';
  if (n === 'summative' || n === 'submative') return 'summative';
  return null;
};

// Head max = sum of its sub-component max marks (or its own max_marks when it has none).
// Group max = sum of (head max x head ratio), same as buildStudentSubjectResults.
const buildMaxMarks = (assessments) => {
  const heads = assessments.map((a) => {
    const headMax = a.components.length
      ? a.components.reduce((s, c) => s + Number(c.max_marks || 0), 0)
      : Number(a.max_marks || 0);
    return {
      exam_assessment_id: a.id,
      max_marks: headMax,
      kind: groupKind(a.groupInfo?.group),
      weighted: headMax * (Number(a.ratio) || 1),
    };
  });

  const sumKind = (kind) => {
    const list = heads.filter((h) => h.kind === kind);
    return list.length ? list.reduce((s, h) => s + h.weighted, 0) : null;
  };
  const formative_max = sumKind('formative');
  const summative_max = sumKind('summative');

  return {
    heads,
    formative_max,
    summative_max,
    total_max: (formative_max || 0) + (summative_max || 0),
  };
};


// Updates existing rows in one UPDATE ... JOIN per 500 rows instead of one query per row.
// keyCols find the row (<=> so NULL matches NULL), valueCols are the only columns changed.
const bulkUpdate = async (table, keyCols, valueCols, rows, transaction) => {
  const cols = [...keyCols, ...valueCols];
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const replacements = [];
    const selects = chunk.map((row, index) => {
      cols.forEach((c) => replacements.push(row[c] ?? null));
      return 'SELECT ' + cols.map((c) => (index === 0 ? `? AS \`${c}\`` : '?')).join(', ');
    });
    const sql = `UPDATE \`${table}\` t
      JOIN (${selects.join(' UNION ALL ')}) v
        ON ${keyCols.map((c) => `t.\`${c}\` <=> v.\`${c}\``).join(' AND ')}
      SET ${valueCols.map((c) => `t.\`${c}\` = v.\`${c}\``).join(', ')}, t.updatedAt = NOW()`;
    await sequelize.query(sql, { replacements, transaction });
  }
};

const resultMarkEntryListController = {

  generateResultPdf: asyncHandler(generateResultPdf),

  gradewiseResultPdf: asyncHandler(gradewiseResultPdf),

  generateFormativeSummativeTotalGradeResultPdf: asyncHandler(generateFormativeSummativeTotalGradeResultPdf),

  totalMarkAndGradewiseReport: asyncHandler(totalMarkAndGradewiseReport),

  formativeSummativeTotalAndGradewiseReport: asyncHandler(formativeSummativeTotalAndGradewiseReport),

  legalpapersizedReport: asyncHandler(legalpapersizedReport),

  marksinstituelegalpapersizedreport: asyncHandler(marksinstituelegalpapersizedreport),

  subjectWiseTopperReport: asyncHandler(subjectWiseTopperReport),




  importMarks: asyncHandler(async (req, res) => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer);
    const sheet = workbook.getWorksheet("Marks");
    const meta = workbook.getWorksheet("Meta");
    if (!sheet || !meta) {
      return res.status(400).json({ success: false, message: "Invalid file" });
    }
    // 1. Read the Meta sheet
    const metaValues = {};
    meta.eachRow((r) => { metaValues[r.getCell(1).text] = r.getCell(2).text; });
    const resultMarkEntryId = Number(metaValues.result_mark_entry_id);
    const startRow = Number(metaValues.data_start_row) || 6;
    const layout = JSON.parse(metaValues.layout);
    const studentIdByRow = new Map(
      JSON.parse(metaValues.students || "[]").map((s) => [s.row, s.student_id])
    );
    console.log('termid************************', metaValues.term_id)




    const markColumns = layout.groups.flatMap((g) =>
      g.heads.flatMap((h) =>
        h.marks.map((m) => ({
          col: m.col,
          assessment_id: h.assessment_id,
          assessment_component_id: m.assessment_component_id,
          max_marks: m.max_marks,
        }))
      )
    );

    const rows = [];
    const errors = [];
    const studentIds = new Set();
    for (let r = startRow; r <= sheet.rowCount; r += 1) {
      const studentId = studentIdByRow.get(r);
      if (!studentId) continue;
      studentIds.add(studentId);
      markColumns.forEach((c) => {
        const raw = sheet.getCell(r, c.col).value;
        const value = raw && typeof raw === "object" && "result" in raw ? raw.result : raw;
        const marks = value === null || value === "" ? null : Number(value);
        if (marks !== null && (!Number.isFinite(marks) || marks < 0 || marks > c.max_marks)) {
          errors.push({ row: r, column: sheet.getColumn(c.col).letter, message: `Marks must be 0-${c.max_marks}` });
          return;
        }
        rows.push({
          result_mark_entry_list_id: resultMarkEntryId,
          student_id: studentId,
          exam_assessment_id: c.assessment_id,
          assessment_component_id: c.assessment_component_id ?? null,
          marks,
        });
      });
    }

    const groupIds = layout.groups.map((g) => g.group_id);
    const groups = await assessment_group.findAll({ where: { id: groupIds } });
    const groupNameById = new Map(groups.map((g) => [g.id, g.group]));

    const studentRows = JSON.parse(metaValues.students || "[]");
    const headResults = buildStudentHeadResults({
      sheet,
      layout,
      studentRows,
      examSchemeId: Number(metaValues.exam_scheme_id),
      subjectId: Number(metaValues.subject_id),
    });
    const subjectResults = buildStudentSubjectResults({
      sheet,
      layout,
      studentRows,
      headResults,
      groupNameById,
      examSchemeId: Number(metaValues.exam_scheme_id),
      subjectId: Number(metaValues.subject_id),
    });

    if (errors.length) {
      return res.status(400).json({ success: false, message: "Some marks are invalid. Nothing was saved.", errors });
    }

    await sequelize.transaction(async (transaction) => {
      await bulkUpdate(
        'student_marks',
        ['result_mark_entry_list_id', 'student_id', 'exam_assessment_id', 'assessment_component_id'],
        ['marks'],
        rows,
        transaction
      );
      await bulkUpdate(
        'student_subject_results',
        ['exam_scheme_id', 'student_id', 'subject_id'],
        ['formative_obtained', 'summative_obtained', 'total_obtained'],
        subjectResults,
        transaction
      );
      await bulkUpdate(
        'student_head_results',
        ['exam_scheme_id', 'student_id', 'subject_id', 'exam_assessment_id'],
        ['obtained', 'converted'],
        headResults,
        transaction
      );
    });

    res.json({ success: true, message: "Marks entered successfully" });









  }),


  create: asyncHandler(async (req, res) => {
    let body = req.body;
    let { class_id, division_id, exam_scheme_id, term_id, subject_id, sort_by } = body
    if (!exam_scheme_id || !class_id || !division_id || !subject_id) {
      return res.status(400).json({ message: 'exam_scheme_id, class_id, division_id and subject_id are required' })
    }

    // ---------- STEP 1: load the subject's heads / sub-components and the division's students ----------
    let [allassesmentandcomponent, students] = await Promise.allSettled([getAssessmentAndComponent(exam_scheme_id, subject_id), getStudents(class_id, division_id)])

    let allassesmentandcomponentData = [];
    let studentsData = []
    console.log('students****************>', students.value)



    if (allassesmentandcomponent.status === 'fulfilled' && students.status === 'fulfilled') {
      allassesmentandcomponentData = allassesmentandcomponent.value
      studentsData = students.value

    }
    else {
      return res.status(400).json({ message: 'Failed to get assessment and component or students' })
    }
    console.log('allassesmentandcomponentData****>>>>>', allassesmentandcomponentData);

    // ---------- STEP 2: load the heads with max marks and the exam configure of this subject ----------
    const [assessments, examConfigure] = await Promise.all([
      loadColumns(exam_scheme_id, subject_id),
      exam_configure.findOne({
        where: { exam_id: exam_scheme_id, class_id, term_id, subject_id },
        attributes: ['id', 'is_included_in_total'],
      }),
    ]);
    const maxMarks = buildMaxMarks(assessments);

    // ---------- STEP 3: prepare rows for student_head_results and student_subject_results ----------
    // One head row per student per head (with max marks) and one subject row per student
    const headRows = [];
    const subjectRows = [];
    for (const student of studentsData) {
      for (const head of maxMarks.heads) {
        headRows.push({
          exam_scheme_id,
          student_id: student.id,
          subject_id,
          exam_assessment_id: head.exam_assessment_id,
          max_marks: head.max_marks,
        });
      }
      subjectRows.push({
        exam_scheme_id,
        student_id: student.id,
        subject_id,
        exam_configure_id: examConfigure?.id ?? null,
        formative_max: maxMarks.formative_max,
        summative_max: maxMarks.summative_max,
        total_max: maxMarks.total_max,
        is_included_in_total: examConfigure?.is_included_in_total ?? true,
      });
    }

    // ---------- STEP 4: save everything in one transaction (any failure rolls back all of it) ----------
    const entryWhere = { exam_scheme_id, division_id, subject_id };
    const { entryId, isNewEntry } = await sequelize.transaction(async (transaction) => {
      // Entry list: create it, or only update sort_by when it already exists
      let entry = await result_mark_entry_list.findOne({ where: entryWhere, transaction });
      const isNewEntry = !entry;
      if (entry) {
        await entry.update({ searchbystudent: sort_by ?? null }, { transaction });
      } else {
        entry = await result_mark_entry_list.create(
          { ...entryWhere, searchbystudent: sort_by ?? null },
          { transaction }
        );
      }

      // ===== SAVE 1: student_marks (always saved) =====
      // One row per student per head / sub-component; for an existing entry only missing rows are added
      const payload = makePayload(entry.id, allassesmentandcomponentData, studentsData);
      let newRows = payload;
      if (!isNewEntry) {
        const existingRows = await student_mark.findAll({
          where: { result_mark_entry_list_id: entry.id },
          attributes: ['student_id', 'exam_assessment_id', 'assessment_component_id'],
          raw: true,
          transaction,
        });
        const existingKeys = new Set(existingRows.map(markKey));
        newRows = payload.filter((row) => !existingKeys.has(markKey(row)));
      }

      for (let i = 0; i < newRows.length; i += 1000) {
        await student_mark.bulkCreate(newRows.slice(i, i + 1000), { transaction });
      }

      // ===== SAVE 2: student_head_results =====
      // Existing rows keep their obtained/grade/pass values; only max_marks is refreshed
      const headKey = (row) => `${row.student_id}|${row.exam_assessment_id}`;
      const existingHeads = await student_head_result.findAll({
        where: { exam_scheme_id, subject_id, student_id: studentsData.map((s) => s.id) },
        attributes: ['student_id', 'exam_assessment_id'],
        raw: true,
        transaction,
      });
      const existingHeadKeys = new Set(existingHeads.map(headKey));
      const newHeadRows = headRows.filter((row) => !existingHeadKeys.has(headKey(row)));

      for (const head of maxMarks.heads) {
        await student_head_result.update(
          { max_marks: head.max_marks },
          { where: { exam_scheme_id, subject_id, exam_assessment_id: head.exam_assessment_id }, transaction }
        );
      }
      for (let i = 0; i < newHeadRows.length; i += 1000) {
        await student_head_result.bulkCreate(newHeadRows.slice(i, i + 1000), { transaction });
      }

      // ===== SAVE 3: student_subject_results =====
      // Inserts new rows; existing rows only get the config link and max marks refreshed
      if (subjectRows.length) {
        await student_subject_result.bulkCreate(subjectRows, {
          updateOnDuplicate: [
            'exam_configure_id',
            'formative_max',
            'summative_max',
            'total_max',
            'is_included_in_total',
            'updatedAt',
          ],
          transaction,
        });
      }

      return { entryId: entry.id, isNewEntry };
    });

    // ---------- STEP 5: response ----------
    const data = await result_mark_entry_list.findByPk(entryId, {
      include: [...entryListInclude, marksInclude],
    });
    res.status(isNewEntry ? 201 : 200).json({
      success: true,
      message: isNewEntry ? 'Mark entry created successfully' : 'Mark entry updated successfully',
      data,
    });


  }),
  generateresult: asyncHandler(async (req, res) => {
    let body = req.body;
    let { class_id, division_id, exam_scheme_id, term_id } = body
    let student = await getStudents(class_id, division_id);

    let allconfig = await exam_configure.findAll({ where: { exam_id: exam_scheme_id, class_id: class_id, term_id: term_id } })
    for (let config of allconfig) {
      let studentresults = await student_subject_result.findAll({
        where: {
          exam_scheme_id: exam_scheme_id,
          subject_id: config.subject_id,
          student_id: student.map((s) => s.id),
        },
      })
      let grade = null;
      grade = await grade_scale.findOne(
        {
          where: {
            id: config.grade_scale_id
          },
          include: [
            {
              model: grade_scale_range,
              as: 'ranges',
              attributes: ['id', 'grade_scale_id', 'min_percent', 'max_percent', 'grade']
            }
          ],
        })

      for (let studentresult of studentresults) {
        // Round half up: 65.49 → 65, 65.5 / 65.6 → 66 (only for these two converted values)
        const formative_converted = Math.round(
          Number(config.formative_ratio || 0) * Number(studentresult.formative_obtained || 0)
        );
        const summative_converted = Math.round(
          Number(config.summative_ratio || 0) * Number(studentresult.summative_obtained || 0)
        );

        // If subject total_max already matches the grade scale top (e.g. 100),
        // total_converted = total_obtained; otherwise use ratio conversion.
        const highestMaxPercent = Math.max(
          ...(grade?.ranges || []).map((g) => Number(g.max_percent)).filter((n) => Number.isFinite(n)),
          0
        );
        const totalMax = Number(studentresult.total_max);
        const totalObtained = Number(studentresult.total_obtained);
        const total_converted_marks =
          Number.isFinite(totalMax) && totalMax === highestMaxPercent
            ? totalObtained
            : formative_converted + summative_converted;

        const formative_pass = formative_converted >= Number(config.formative_passing || 0) ? 1 : 0;
        const summative_pass = summative_converted >= Number(config.summative_passing || 0) ? 1 : 0;
        // is_pass uses total_obtained (or separate formative/summative), not total_converted
        const is_pass = config.is_separate_passing
          ? formative_pass && summative_pass
            ? 1
            : 0
          : totalObtained >= Number(config.total_passing || 0)
            ? 1
            : 0;

        const gradeInRange = (value) =>
          grade?.ranges.find(
            (g) => value >= Number(g.min_percent) && value <= Number(g.max_percent)
          )?.grade;

        await studentresult.update({
          formative_converted,
          summative_converted,
          formative_pass,
          summative_pass,
          formative_grade: gradeInRange(formative_converted),
          summative_grade: gradeInRange(summative_converted),
          is_pass,
          total_grade: gradeInRange(total_converted_marks),
        });
      }
    }
    res.json({ success: true, message: "Result generated successfully" })
  }),

  getAll: asyncHandler(async (req, res) => {
    const filters = {
      exam_scheme_id: ['exam_scheme_id', 'examSchemeId'],
      division_id: ['division_id', 'divisionId'],
      subject_id: ['subject_id', 'subjectId'],
      '$scheme.exam_name_id$': ['exam_name_id', 'examId'],
      '$scheme.class_id$': ['class_id', 'classId'],
      '$scheme.term_id$': ['term_id', 'termId'],
    };

    const where = {};
    for (const [field, names] of Object.entries(filters)) {
      for (const name of names) {
        const value = toNumberOrNull(getQueryValue(req.query, name));
        if (value) {
          where[field] = value;
          break;
        }
      }
    }

    const include = toBoolean(getQueryValue(req.query, 'include_marks'))
      ? [...entryListInclude, marksInclude]
      : entryListInclude;

    const result = await getDataTable(req, result_mark_entry_list, ['searchbystudent'], where, include);
    res.json(result);
  }),

  getallstudentbyresultmarkentrylist: asyncHandler(async (req, res) => {
    const entryListId = toNumberOrNull(req.params.id);
    console.log('entrylistid:::::::::::::::::::', entryListId)
    if (!entryListId) throw httpError(400, 'Valid result mark entry list id is required');

    const query = `select distinct p.id, p.reg_no, p.rollnumber, p.first_name, p.last_name, p.father_name,
    result_mark_entry_list_id,exam_assessment_id,assessment_component_id,marks,student_id
      from student_marks sm
      inner join par_student_personal_informations p on p.id = sm.student_id
      where sm.result_mark_entry_list_id = :entryListId
      order by p.rollnumber, p.first_name;`;
    const data = await sequelize.query(query, {
      replacements: { entryListId },
      type: sequelize.QueryTypes.SELECT,
    });

    res.json({ success: true, count: data.length, data });
  }),

  getallco_scholasticstudentbyresultmarkentrylist: asyncHandler(async (req, res) => {
    const entryListId = toNumberOrNull(req.params.id);
    if (!entryListId) throw httpError(400, 'Valid result mark entry list id is required');

    const query = `select distinct p.id, p.reg_no, p.rollnumber, p.first_name, p.last_name, p.father_name,csm.grade
      from student_co_scholastic_marks csm
      inner join par_student_personal_informations p on p.reg_no = csm.student_reg_no
      where csm.result_mark_entry_list_id = :entryListId
      order by p.rollnumber, p.first_name;`;
    const data = await sequelize.query(query, {
      replacements: { entryListId },
      type: sequelize.QueryTypes.SELECT,
    });

    res.json({ success: true, count: data.length, data });
  }),
};

module.exports = resultMarkEntryListController;
