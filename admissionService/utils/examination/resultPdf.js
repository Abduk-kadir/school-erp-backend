'use strict';

const fs = require('fs');
const path = require('path');
const {
  par_student_personal_information,
  class_master,
  term,
  division_master,
  Subject,
  exam_scheme,
  exam_name,
  exam_assessment,
  assessment_component,
  assessment_group,
  component,
  classWiseSchool,
  sequelize,
} = require('../../models');
const { CLASSWISE_LOGO_UPLOAD_ROOT } = require('../../middlewares/multerConfig');
const pdfMake = require('pdfmake');
const Roboto = require('pdfmake/fonts/Roboto');

const showValue = (value) => (value === null || value === undefined || value === '' ? '-' : value);

const showDate = (value) => {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : showValue(value);
};

const groupKind = (name) => {
  const n = String(name || '').trim().toLowerCase();
  if (n === 'formative') return 'formative';
  if (n === 'summative' || n === 'submative') return 'summative';
  return null;
};

const groupHeads = (heads) => {
  const groups = [];
  heads.forEach((head) => {
    let group = groups.find((g) => g.id === head.group_id);
    if (!group) {
      group = { id: head.group_id, name: head.groupInfo?.group, assessments: [] };
      groups.push(group);
    }
    group.assessments.push(head);
  });
  return groups;
};

const loadSchemeHeads = async (exam_scheme_id, class_id, term_id) => {
  const assessments = await exam_assessment.findAll({
    where: { exam_scheme_id },
    include: [
      { model: exam_scheme, as: 'scheme', attributes: [], where: { class_id, term_id } },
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
      ['subject_id', 'ASC'],
      [{ model: assessment_component, as: 'components' }, 'sequence', 'ASC'],
    ],
  });

  const heads = new Map();
  for (const row of assessments) {
    const assessment = row.get({ plain: true });
    if (!assessment.group_id || !assessment.component_id || !assessment.groupInfo) continue;

    const key = `${assessment.group_id}|${assessment.component_id}`;
    const head = heads.get(key);
    if (!head) {
      heads.set(key, assessment);
      continue;
    }
    for (const sub of assessment.components) {
      if (!head.components.some((c) => c.component_id === sub.component_id)) head.components.push(sub);
    }
  }
  return [...heads.values()];
};

// Scholastic subjects for mark tables: exam_configure for this exam/class/term.
// grade_scale type "descriptor" means co-scholastic — those stay out of the mark table.
// Row/column order follows exam_configure.sequence (different exams can have different sequences).
const loadMarkSubjects = async (exam_scheme_id, class_id, term_id) => {
  return sequelize.query(
    `SELECT ec.subject_id, s.value AS subject_name, ec.sequence, ec.is_shown_only_grade, ec.is_included_in_total
     FROM exam_configures ec
     INNER JOIN Subjects s ON s.id = ec.subject_id
     INNER JOIN grade_scales gs ON gs.id = ec.grade_scale_id
     WHERE ec.exam_id = :exam_scheme_id
       AND ec.class_id = :class_id
       AND ec.term_id = :term_id
       AND gs.type <> 'descriptor'
     ORDER BY ec.sequence ASC, ec.subject_id ASC`,
    {
      replacements: { exam_scheme_id, class_id, term_id },
      type: sequelize.QueryTypes.SELECT,
    }
  );
};

const getStudentMarksRow = async (exam_scheme_id, studentIds, heads, class_id, term_id) => {
  const rowsByStudent = new Map();
  if (!studentIds.length) return rowsByStudent;

  const select = (sql) =>
    sequelize.query(sql, {
      replacements: { exam_scheme_id, studentIds },
      type: sequelize.QueryTypes.SELECT,
    });
  const [assessmentRows, markRows, headRows, subjectRows, markSubjects] = await Promise.all([
    select(`SELECT ea.id AS exam_assessment_id, ea.subject_id, s.value AS subject_name, ea.group_id, ea.component_id,
              ac.id AS assessment_component_id, ac.component_id AS sub_component_id
            FROM exam_assessments ea
            JOIN Subjects s ON s.id = ea.subject_id
            LEFT JOIN assessment_components ac ON ac.exam_assessment_id = ea.id
            WHERE ea.exam_scheme_id = :exam_scheme_id
            ORDER BY ea.subject_id`),
    select(`SELECT sm.student_id, sm.exam_assessment_id, sm.assessment_component_id, sm.marks
            FROM student_marks sm
            JOIN exam_assessments ea ON ea.id = sm.exam_assessment_id
            WHERE ea.exam_scheme_id = :exam_scheme_id AND sm.student_id IN (:studentIds)`),
    select(`SELECT student_id, exam_assessment_id, obtained, converted
            FROM student_head_results
            WHERE exam_scheme_id = :exam_scheme_id AND student_id IN (:studentIds)`),
    select(`SELECT student_id, subject_id, formative_obtained, formative_grade, summative_obtained, summative_grade,
              total_obtained, total_max, total_grade
            FROM student_subject_results
            WHERE exam_scheme_id = :exam_scheme_id AND student_id IN (:studentIds)`),
    loadMarkSubjects(exam_scheme_id, class_id, term_id),
  ]);

  const assessmentByKey = new Map();
  assessmentRows.forEach((r) => {
    const key = `${r.subject_id}|${r.group_id}|${r.component_id}`;
    if (!assessmentByKey.has(key)) assessmentByKey.set(key, { id: r.exam_assessment_id, subs: new Map() });
    if (r.assessment_component_id) {
      assessmentByKey.get(key).subs.set(r.sub_component_id, r.assessment_component_id);
    }
  });
  const marks = new Map(
    markRows.map((r) => [`${r.student_id}|${r.exam_assessment_id}|${r.assessment_component_id ?? 0}`, r.marks])
  );
  const headResults = new Map(headRows.map((r) => [`${r.student_id}|${r.exam_assessment_id}`, r]));
  const subjectResults = new Map(subjectRows.map((r) => [`${r.student_id}|${r.subject_id}`, r]));

  const show = (v) => (v === null || v === undefined || v === '' ? '-' : String(Number.isNaN(Number(v)) ? v : Number(v)));
  const cell = (v, bold = false) => ({ text: show(v), style: 'cell', bold });
  const groups = groupHeads(heads);

  studentIds.forEach((studentId) => {
    const rows = [];
    markSubjects.forEach((subject) => {
      const subjectId = subject.subject_id;
      const subjectResult = subjectResults.get(`${studentId}|${subjectId}`);
      const row = [{ text: subject.subject_name, style: 'subject' }];
      // Grade-only subjects print "-" in every marks cell; grade cells are unchanged
      const markCell = (v, bold = false) => cell(subject.is_shown_only_grade ? null : v, bold);

      groups.forEach((group) => {
        group.assessments.forEach((head) => {
          const assessment = assessmentByKey.get(`${subjectId}|${head.group_id}|${head.component_id}`);
          const subs = head.components.length ? head.components : [null];
          subs.forEach((sub) => {
            const subId = sub ? assessment?.subs.get(sub.component_id) : 0;
            row.push(markCell(assessment && subId !== undefined ? marks.get(`${studentId}|${assessment.id}|${subId}`) : null));
          });
          const headResult = assessment ? headResults.get(`${studentId}|${assessment.id}`) : null;
          row.push(markCell(headResult?.obtained), markCell(headResult?.converted));
        });

        const kind = groupKind(group.name);
        row.push(markCell(kind && subjectResult?.[`${kind}_obtained`], true), cell(kind && subjectResult?.[`${kind}_grade`], true));
      });

      row.push(markCell(subjectResult?.total_obtained, true), cell(subjectResult?.total_grade, true));
      rows.push(row);
    });

    // GRAND TOTAL / PERCENTAGE: label in the subject column, value in one cell spanning the rest.
    // Only subjects with exam_configure.is_included_in_total count toward it.
    const results = markSubjects
      .filter((s) => s.is_included_in_total)
      .map((s) => subjectResults.get(`${studentId}|${s.subject_id}`));
    const obtained = results.reduce((sum, r) => sum + (Number(r?.total_obtained) || 0), 0);
    const max = results.reduce((sum, r) => sum + (Number(r?.total_max) || 0), 0);
    const hasTotals = results.some((r) => r?.total_obtained != null) && max > 0;
    const format = (value) => String(Math.round(Number(value) * 100) / 100);
    const spanCols = rows.length ? rows[0].length - 1 : 0;
    const footerRow = (label, value) => [
      { text: label, style: 'subject' },
      { text: value, style: 'cell', bold: true, alignment: 'center', colSpan: spanCols },
      ...Array(Math.max(spanCols - 1, 0)).fill({}),
    ];
    if (spanCols > 0) {
      rows.push(footerRow('GRAND TOTAL', hasTotals ? `${format(obtained)} / ${format(max)}` : '-'));
      rows.push(footerRow('PERCENTAGE', hasTotals ? `${format((obtained / max) * 100)}%` : '-'));
    }
    rowsByStudent.set(studentId, rows);
  });

  return rowsByStudent;
};

const buildMarksHeader = (assessments) => {
  const groups = groupHeads(assessments);
  const rows = [[], [], []];
  const add = (rowNo, text, rowSpan = 1, colSpan = 1) => {
    const cell = { text, style: 'tableHeader' };
    if (rowSpan > 1) cell.rowSpan = rowSpan;
    if (colSpan > 1) cell.colSpan = colSpan;
    rows[rowNo].push(cell);
    for (let c = 1; c < colSpan; c++) rows[rowNo].push({});
    for (let r = rowNo + 1; r < rowNo + rowSpan; r++) {
      for (let c = 0; c < colSpan; c++) rows[r].push({});
    }
  };

  add(0, 'SUBJECT', 3);
  let grandMax = 0;
  groups.forEach((group) => {
    const groupMax = group.assessments.reduce((s, a) => s + Number(a.max_marks || 0), 0);
    const groupCols = group.assessments.reduce((s, a) => s + (a.components.length || 1) + 2, 0);
    grandMax += groupMax;

    add(0, `${group.name} Marks`, 1, groupCols);
    group.assessments.forEach((a) => {
      const components = a.components || [];
      add(1, `${a.componentInfo?.component_name} (${Number(a.max_marks)})`, 1, (components.length || 1) + 2);
      if (components.length) {
        components.forEach((c) => add(2, `${c.componentInfo?.component_name} (${Number(c.max_marks)})`));
      } else {
        add(2, `Marks (${Number(a.max_marks)})`);
      }
      const subHeadTotal = components.length
        ? components.reduce((s, c) => s + Number(c.max_marks || 0), 0)
        : Number(a.max_marks || 0);
      add(2, `Total (${subHeadTotal})`);
      add(2, `Total Converted (${Number(a.max_marks)})`);
    });
    add(0, `${group.name} Total Marks (${groupMax})`, 3);
    add(0, `${group.name} Grade`, 3);
  });
  add(0, `Grand Total (${grandMax})`, 3);
  add(0, 'Total Grade', 3);
  return rows;
};

const loadCoScholasticByStudent = async (exam_scheme_id, division_id) => {
  const rows = await sequelize.query(
    `SELECT csm.student_reg_no, csm.grade, s.value AS subject_name
     FROM student_co_scholastic_marks csm
     INNER JOIN result_mark_entry_lists rmel ON rmel.id = csm.result_mark_entry_list_id
     INNER JOIN Subjects s ON s.id = rmel.subject_id
     WHERE rmel.exam_scheme_id = :exam_scheme_id
       AND rmel.division_id = :division_id
     ORDER BY s.value ASC, csm.id ASC`,
    {
      replacements: { exam_scheme_id, division_id },
      type: sequelize.QueryTypes.SELECT,
    }
  );

  const byRegNo = new Map();
  for (const row of rows) {
    const key = String(row.student_reg_no);
    if (!byRegNo.has(key)) byRegNo.set(key, []);
    byRegNo.get(key).push({
      subject: row.subject_name || '-',
      grade: row.grade == null || String(row.grade).trim() === '' ? '-' : String(row.grade).trim(),
    });
  }
  return byRegNo;
};

const buildCoScholasticTable = (items, title) => {
  const list = Array.isArray(items) ? items : [];
  const headerCell = (text) => ({ text, style: 'tableHeader', alignment: 'center' });
  const subjectCell = (text) => ({ text: text || '', style: 'subject' });
  const gradeCell = (text) => ({ text: text || '', style: 'cell', bold: true });
  const empty = { text: '', style: 'cell' };

  const body = [
    [{ text: title, style: 'tableHeader', colSpan: 4, alignment: 'left' }, {}, {}, {}],
    [headerCell('SUBJECT'), headerCell('GRADE'), headerCell('SUBJECT'), headerCell('GRADE')],
  ];

  if (!list.length) {
    body.push([empty, empty, empty, empty]);
  } else {
    for (let i = 0; i < list.length; i += 2) {
      const left = list[i];
      const right = list[i + 1];
      body.push([
        subjectCell(left.subject),
        gradeCell(left.grade),
        right ? subjectCell(right.subject) : empty,
        right ? gradeCell(right.grade) : empty,
      ]);
    }
  }

  return {
    table: {
      widths: ['*', 60, '*', 60],
      body,
    },
    layout: {
      hLineWidth: (i, node) => (i === 0 || i === 1 || i === 2 || i === node.table.body.length ? 0.8 : 0.4),
      vLineWidth: () => 0.4,
      hLineColor: () => '#333',
      vLineColor: () => '#333',
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
    unbreakable: true,
    margin: [0, 10, 0, 0],
  };
};

const loadAttendanceByStudent = async (exam_scheme_id) => {
  const rows = await sequelize.query(
    `SELECT reg_no,
            COALESCE(SUM(present_day), 0) AS present_day,
            COALESCE(SUM(working_day), 0) AS working_day
     FROM result_attendances
     WHERE exam_scheme_id = :exam_scheme_id
     GROUP BY reg_no`,
    {
      replacements: { exam_scheme_id },
      type: sequelize.QueryTypes.SELECT,
    }
  );

  const byRegNo = new Map();
  for (const row of rows) {
    byRegNo.set(String(row.reg_no), {
      present_day: Number(row.present_day) || 0,
      working_day: Number(row.working_day) || 0,
    });
  }
  return byRegNo;
};

const loadPersonalityByStudent = async (exam_scheme_id) => {
  const rows = await sequelize.query(
    `SELECT apas.reg_no, pq.question, pa.answer, pa.sequence
     FROM assign_personality_answer_to_students apas
     LEFT JOIN personality_questions pq ON pq.id = apas.question_id
     LEFT JOIN personality_answers pa ON pa.id = apas.answer_id
     WHERE apas.exam_scheme_id = :exam_scheme_id
     ORDER BY pa.sequence ASC, apas.id ASC`,
    {
      replacements: { exam_scheme_id },
      type: sequelize.QueryTypes.SELECT,
    }
  );

  const byRegNo = new Map();
  for (const row of rows) {
    const key = String(row.reg_no);
    if (!byRegNo.has(key)) byRegNo.set(key, []);
    byRegNo.get(key).push({
      question: row.question == null || String(row.question).trim() === '' ? '-' : String(row.question).trim(),
      answer: row.answer == null || String(row.answer).trim() === '' ? '-' : String(row.answer).trim(),
    });
  }
  return byRegNo;
};

const buildPersonalityDevelopmentTable = (items) => {
  const list = Array.isArray(items) ? items : [];
  const headerCell = (text) => ({ text, style: 'tableHeader', alignment: 'center' });
  const questionCell = (text) => ({ text: text || '', style: 'subject' });
  const answerCell = (text) => ({ text: text || '', style: 'cell', bold: true });
  const empty = { text: '', style: 'cell' };

  const body = [
    [
      headerCell('PERSONALITY DEVELOPMENT'),
      headerCell('REMARK'),
      headerCell('PERSONALITY DEVELOPMENT'),
      headerCell('REMARK'),
    ],
  ];

  if (!list.length) {
    body.push([empty, empty, empty, empty]);
  } else {
    for (let i = 0; i < list.length; i += 2) {
      const left = list[i];
      const right = list[i + 1];
      body.push([
        questionCell(left.question),
        answerCell(left.answer),
        right ? questionCell(right.question) : empty,
        right ? answerCell(right.answer) : empty,
      ]);
    }
  }

  return {
    table: {
      widths: ['*', 80, '*', 80],
      body,
    },
    layout: {
      hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
      vLineWidth: () => 0.4,
      hLineColor: () => '#333',
      vLineColor: () => '#333',
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
    unbreakable: true,
    margin: [0, 10, 0, 0],
  };
};

const loadDescriptiveRemarksByStudent = async (exam_scheme_id) => {
  const rows = await sequelize.query(
    `SELECT adr.reg_no, adr.sequence, dr.remark
     FROM assign_descriptive_remarks adr
     INNER JOIN descriptive_remarks dr ON dr.id = adr.remark_id
     WHERE adr.exam_scheme_id = :exam_scheme_id
     ORDER BY adr.sequence ASC, adr.id ASC`,
    {
      replacements: { exam_scheme_id },
      type: sequelize.QueryTypes.SELECT,
    }
  );

  const byRegNo = new Map();
  for (const row of rows) {
    const key = String(row.reg_no);
    if (!byRegNo.has(key)) byRegNo.set(key, []);
    const remark = row.remark == null ? '' : String(row.remark).trim();
    if (remark) byRegNo.get(key).push(remark);
  }
  return byRegNo;
};

const buildDescriptiveRemarksSection = (remarks) => {
  const list = Array.isArray(remarks) ? remarks.filter(Boolean) : [];
  const content = [
    { text: 'DESCRIPTIVE REMARKS :', bold: true, fontSize: 10, margin: [0, 0, 0, 6] },
  ];

  if (!list.length) {
    content.push({ text: '-', fontSize: 9, bold: true });
  } else {
    content.push({
      ol: list.map((remark) => ({ text: remark, fontSize: 9, bold: true })),
      margin: [0, 0, 0, 0],
    });
  }

  return {
    table: {
      widths: ['*'],
      body: [[{ stack: content }]],
    },
    layout: {
      hLineWidth: () => 0.8,
      vLineWidth: () => 0.8,
      hLineColor: () => '#000',
      vLineColor: () => '#000',
      paddingLeft: () => 8,
      paddingRight: () => 8,
      paddingTop: () => 6,
      paddingBottom: () => 6,
    },
    unbreakable: true,
    margin: [0, 10, 0, 0],
  };
};

const buildSignatureSection = () => ({
  table: {
    widths: ['*', '*', '*', '*'],
    body: [
      [
        "Class Teacher's Signature",
        "Headmistress's Signature",
        "Principal's Signature",
        "Parent's Signature",
      ].map((text) => ({ text, fontSize: 9, bold: true, alignment: 'center' })),
    ],
  },
  layout: 'noBorders',
  unbreakable: true,
  margin: [0, 40, 0, 0],
});

const loadGradeScaleRanges = async (exam_scheme_id) => {
  return sequelize.query(
    `SELECT gsr.grade, gsr.min_percent, gsr.max_percent
     FROM exam_schemes es
     INNER JOIN grade_scale_ranges gsr ON gsr.grade_scale_id = es.grade_scale_id
     WHERE es.id = :exam_scheme_id
     ORDER BY gsr.max_percent DESC, gsr.sequence ASC, gsr.id ASC`,
    {
      replacements: { exam_scheme_id },
      type: sequelize.QueryTypes.SELECT,
    }
  );
};

const buildGradeScaleKeyTable = (ranges) => {
  const list = Array.isArray(ranges) ? ranges : [];
  if (!list.length) return null;

  const percent = (value) => (value == null ? '' : `${Number(value)}%`);
  const rangeCell = (range) => ({
    text: `${percent(range.min_percent)} To ${percent(range.max_percent)}`,
    style: 'cell',
    bold: true,
    fontSize: 8,
  });
  const gradeCell = (range) => ({ text: range.grade || '', style: 'cell', bold: true, fontSize: 9 });

  return {
    stack: [
      { text: 'Key for Graded Subjects :', fontSize: 9, bold: true, margin: [0, 0, 0, 3] },
      {
        table: {
          widths: list.map(() => '*'),
          body: [list.map(rangeCell), list.map(gradeCell)],
        },
        layout: {
          hLineWidth: () => 0.8,
          vLineWidth: () => 0.8,
          hLineColor: () => '#000',
          vLineColor: () => '#000',
          paddingLeft: () => 3,
          paddingRight: () => 3,
          paddingTop: () => 2,
          paddingBottom: () => 2,
        },
      },
    ],
    unbreakable: true,
    margin: [0, 10, 0, 0],
  };
};

const loadSubjectGradesByStudent = async (exam_scheme_id, studentIds, class_id, term_id) => {
  const byStudent = new Map();
  if (!studentIds.length) return byStudent;

  const [subjects, rows] = await Promise.all([
    loadMarkSubjects(exam_scheme_id, class_id, term_id),
    sequelize.query(
      `SELECT student_id, subject_id, total_obtained, total_max, total_grade,
              formative_grade, summative_grade, formative_obtained, summative_obtained,
              formative_max, summative_max
       FROM student_subject_results
       WHERE exam_scheme_id = :exam_scheme_id AND student_id IN (:studentIds)`,
      { replacements: { exam_scheme_id, studentIds }, type: sequelize.QueryTypes.SELECT }
    ),
  ]);

  const resultByKey = new Map(rows.map((row) => [`${row.student_id}|${row.subject_id}`, row]));

  for (const studentId of studentIds) {
    byStudent.set(
      studentId,
      subjects.map((subject) => {
        const result = resultByKey.get(`${studentId}|${subject.subject_id}`);
        const clean = (value) => (value == null ? '' : String(value).trim());
        const grade = clean(result?.total_grade);
        return {
          subject: subject.subject_name || '-',
          grade: grade || '-',
          formative_grade: clean(result?.formative_grade),
          summative_grade: clean(result?.summative_grade),
          formative_obtained: result?.formative_obtained == null ? null : Number(result.formative_obtained),
          summative_obtained: result?.summative_obtained == null ? null : Number(result.summative_obtained),
          formative_max: result?.formative_max == null ? null : Number(result.formative_max),
          summative_max: result?.summative_max == null ? null : Number(result.summative_max),
          obtained: result?.total_obtained == null ? null : Number(result.total_obtained),
          max: result?.total_max == null ? null : Number(result.total_max),
          is_included_in_total: Boolean(subject.is_included_in_total),
          is_shown_only_grade: Boolean(subject.is_shown_only_grade),
        };
      })
    );
  }
  return byStudent;
};

// SUBJECT | GRAND TOTAL | TOTAL GRADE, then GRAND TOTAL / PERCENTAGE rows (value spans both columns).
const buildTotalMarkAndGradeTable = (subjects) => {
  const list = Array.isArray(subjects) ? subjects : [];
  const format = (value) => String(Math.round(Number(value) * 100) / 100);

  // Only subjects with exam_configure.is_included_in_total count toward GRAND TOTAL / PERCENTAGE
  const totalList = list.filter((item) => item.is_included_in_total);
  const obtained = totalList.reduce((sum, item) => sum + (item.obtained || 0), 0);
  const max = totalList.reduce((sum, item) => sum + (item.max || 0), 0);
  const hasTotals = totalList.some((item) => item.obtained != null) && max > 0;

  const header = (text) => ({ text, style: 'tableHeader', fontSize: 9, alignment: 'center' });
  const cell = (text, extra = {}) => ({ text, style: 'cell', alignment: 'center', ...extra });
  const subjectCell = (text) => ({ text, style: 'subject' });

  const body = [[header('SUBJECT'), header('GRAND TOTAL'), header('TOTAL GRADE')]];
  list.forEach((item) =>
    body.push([
      subjectCell(item.subject),
      // Grade-only subjects show "-" instead of marks
      cell(item.is_shown_only_grade || item.obtained == null ? '-' : format(item.obtained)),
      cell(item.grade),
    ])
  );
  if (!list.length) body.push([cell('-'), cell('-'), cell('-')]);

  body.push([
    subjectCell('GRAND TOTAL'),
    cell(hasTotals ? `${format(obtained)} / ${format(max)}` : '-', { colSpan: 2 }),
    {},
  ]);
  body.push([
    subjectCell('PERCENTAGE'),
    cell(hasTotals ? `${format((obtained / max) * 100)}%` : '-', { colSpan: 2 }),
    {},
  ]);

  return {
    table: { headerRows: 1, dontBreakRows: true, widths: ['*', 120, 120], body },
    layout: {
      hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
      vLineWidth: () => 0.8,
      hLineColor: () => '#333',
      vLineColor: () => '#333',
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
  };
};

// SUBJECT | FORMATIVE TOTAL | SUMMATIVE TOTAL | GRAND TOTAL | TOTAL GRADE,
// then GRAND TOTAL / PERCENTAGE rows (value spans the four value columns).
const buildFormativeSummativeTotalAndGradeTable = (subjects) => {
  const list = Array.isArray(subjects) ? subjects : [];
  const format = (value) => String(Math.round(Number(value) * 100) / 100);

  // Only subjects with exam_configure.is_included_in_total count toward GRAND TOTAL / PERCENTAGE
  const totalList = list.filter((item) => item.is_included_in_total);
  const obtained = totalList.reduce((sum, item) => sum + (item.obtained || 0), 0);
  const max = totalList.reduce((sum, item) => sum + (item.max || 0), 0);
  const hasTotals = totalList.some((item) => item.obtained != null) && max > 0;

  const header = (text) => ({ text, style: 'tableHeader', fontSize: 9, alignment: 'center' });
  const cell = (text, extra = {}) => ({ text, style: 'cell', alignment: 'center', ...extra });
  const subjectCell = (text) => ({ text, style: 'subject' });
  // Grade-only subjects show "-" instead of marks
  const markCell = (item, value) => cell(item.is_shown_only_grade || value == null ? '-' : format(value));

  const body = [[
    header('SUBJECT'),
    header('FORMATIVE TOTAL'),
    header('SUMMATIVE TOTAL'),
    header('GRAND TOTAL'),
    header('TOTAL GRADE'),
  ]];
  list.forEach((item) =>
    body.push([
      subjectCell(item.subject),
      markCell(item, item.formative_obtained),
      markCell(item, item.summative_obtained),
      markCell(item, item.obtained),
      cell(item.grade),
    ])
  );
  if (!list.length) body.push([cell('-'), cell('-'), cell('-'), cell('-'), cell('-')]);

  body.push([
    subjectCell('GRAND TOTAL'),
    cell(hasTotals ? `${format(obtained)} / ${format(max)}` : '-', { colSpan: 4 }),
    {},
    {},
    {},
  ]);
  body.push([
    subjectCell('PERCENTAGE'),
    cell(hasTotals ? `${format((obtained / max) * 100)}%` : '-', { colSpan: 4 }),
    {},
    {},
    {},
  ]);

  return {
    table: { headerRows: 1, dontBreakRows: true, widths: ['*', 75, 75, 75, 75], body },
    layout: {
      hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
      vLineWidth: () => 0.8,
      hLineColor: () => '#333',
      vLineColor: () => '#333',
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
  };
};

const buildGradewiseMarksTable = (subjects) => {
  const list = Array.isArray(subjects) ? subjects : [];
  const format = (value) => String(Math.round(Number(value) * 100) / 100);

  // Only subjects with exam_configure.is_included_in_total count toward GRAND TOTAL / PERCENTAGE
  const totalList = list.filter((item) => item.is_included_in_total);
  const obtained = totalList.reduce((sum, item) => sum + (item.obtained || 0), 0);
  const max = totalList.reduce((sum, item) => sum + (item.max || 0), 0);
  const hasTotals = totalList.some((item) => item.obtained != null) && max > 0;

  const header = (text) => ({ text, style: 'tableHeader', fontSize: 9, alignment: 'center' });
  const cell = (text, extra = {}) => ({ text, style: 'cell', alignment: 'center', ...extra });

  const body = [[header('SUBJECT'), header('GRADE')]];
  list.forEach((item) => body.push([cell(item.subject), cell(item.grade)]));
  if (!list.length) body.push([cell('-'), cell('-')]);

  body.push([
    cell('GRAND TOTAL'),
    cell(hasTotals ? `${format(obtained)} / ${format(max)}` : '-'),
  ]);
  body.push([
    cell('PERCENTAGE'),
    cell(hasTotals ? `${format((obtained / max) * 100)}%` : '-'),
  ]);

  return {
    table: { headerRows: 1, dontBreakRows: true, widths: ['*', '*'], body },
    layout: {
      hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
      vLineWidth: () => 0.8,
      hLineColor: () => '#333',
      vLineColor: () => '#333',
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
  };
};

const gradeForPercentage = (percentage, ranges) => {
  if (percentage == null || Number.isNaN(percentage)) return '-';
  const match = (ranges || []).find((range) => range.min_percent != null && percentage >= Number(range.min_percent));
  return match?.grade || '-';
};

const buildFormativeSummativeGradeTable = (subjects, gradeScaleRanges) => {
  const list = Array.isArray(subjects) ? subjects : [];

  const obtained = list.reduce((sum, item) => sum + (item.obtained || 0), 0);
  const max = list.reduce((sum, item) => sum + (item.max || 0), 0);
  const hasTotals = list.some((item) => item.obtained != null) && max > 0;
  const overallGrade = hasTotals ? gradeForPercentage((obtained / max) * 100, gradeScaleRanges) : '-';

  const header = (text) => ({ text, style: 'tableHeader', fontSize: 9, alignment: 'center' });
  const cell = (text, extra = {}) => ({ text: text || '---', style: 'cell', alignment: 'center', ...extra });

  const body = [[header('SUBJECT'), header('FORMATIVE'), header('SUMMATIVE'), header('GRADE')]];
  list.forEach((item) =>
    body.push([
      cell(item.subject),
      cell(item.formative_grade),
      cell(item.summative_grade),
      cell(item.grade === '-' ? '' : item.grade),
    ])
  );
  if (!list.length) body.push([cell('-'), cell('-'), cell('-'), cell('-')]);

  body.push([
    cell('OVERALL GRADE'),
    { text: '', style: 'cell', colSpan: 2 },
    {},
    cell(overallGrade),
  ]);

  return {
    table: { headerRows: 1, dontBreakRows: true, widths: ['*', '*', '*', '*'], body },
    layout: {
      hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
      vLineWidth: () => 0.8,
      hLineColor: () => '#333',
      vLineColor: () => '#333',
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
  };
};

// SUBJECT | FORMATIVE (max) | SUMMATIVE (max) | MARKS OBTAINED | GRADE, with a PERCENTAGE + GRADE footer row.
const buildLegalPaperMarksTable = (subjects, gradeScaleRanges) => {
  const list = Array.isArray(subjects) ? subjects : [];
  const format = (value) => String(Math.round(Number(value) * 100) / 100);
  const showMark = (value) => (value == null ? '---' : format(value));

  const formativeMax = list.find((item) => item.formative_max != null)?.formative_max;
  const summativeMax = list.find((item) => item.summative_max != null)?.summative_max;

  const obtained = list.reduce((sum, item) => sum + (item.obtained || 0), 0);
  const max = list.reduce((sum, item) => sum + (item.max || 0), 0);
  const hasTotals = list.some((item) => item.obtained != null) && max > 0;
  const percentage = hasTotals ? (obtained / max) * 100 : null;
  const overallGrade = percentage == null ? '-' : gradeForPercentage(percentage, gradeScaleRanges);

  const header = (text) => ({ text, style: 'tableHeader', fontSize: 8, alignment: 'center' });
  const cell = (text, extra = {}) => ({ text: text || '---', style: 'cell', fontSize: 8, alignment: 'center', ...extra });

  const body = [[
    header('SUBJECT'),
    header(formativeMax != null ? `FORMATIVE (${format(formativeMax)})` : 'FORMATIVE'),
    header(summativeMax != null ? `SUMMATIVE (${format(summativeMax)})` : 'SUMMATIVE'),
    header('MARKS OBTAINED'),
    header('GRADE'),
  ]];

  list.forEach((item) =>
    body.push([
      cell(item.subject, { style: 'subject', alignment: 'left' }),
      cell(showMark(item.formative_obtained)),
      cell(showMark(item.summative_obtained)),
      cell(showMark(item.obtained)),
      cell(item.grade === '-' ? '' : item.grade),
    ])
  );
  if (!list.length) body.push([cell('-'), cell('-'), cell('-'), cell('-'), cell('-')]);

  // Footer uses the same 5 columns: PERCENTAGE | value (spans FORMATIVE+SUMMATIVE) | GRADE | letter
  body.push([
    cell('PERCENTAGE'),
    {
      text: percentage == null ? '-' : `${format(percentage)}%`,
      style: 'cell',
      fontSize: 8,
      bold: true,
      alignment: 'center',
      colSpan: 2,
    },
    {},
    cell('GRADE'),
    cell(overallGrade),
  ]);

  return {
    table: { headerRows: 1, dontBreakRows: true, widths: ['*', 55, 55, 55, 40], body },
    layout: {
      hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
      vLineWidth: () => 0.8,
      hLineColor: () => '#333',
      vLineColor: () => '#333',
      paddingLeft: () => 3,
      paddingRight: () => 3,
      paddingTop: () => 2,
      paddingBottom: () => 2,
    },
  };
};

const buildStudentInfoTable = (student, attendanceByStudent) => {
  const att = attendanceByStudent.get(String(student.reg_no));
  return {
    table: {
      widths: ['*', '*', '*', '*'],
      body: [
        [
          { text: `Name of the Student : ${showValue([student.first_name, student.last_name, student.father_name].filter(Boolean).join(' '))}`, fontSize: 9 },
          { text: `Date of Birth : ${showDate(student.dob)}`, fontSize: 9 },
          { text: `Class : ${showValue(student.classInfo?.class_name)}`, fontSize: 9 },
          { text: `Div : ${showValue(student.divisionInfo?.division_name)}`, fontSize: 9 },
        ],
        [
          { text: `Roll No. : ${showValue(student.rollnumber)}`, fontSize: 9 },
          { text: 'House : -', fontSize: 9 },
          { text: `Reg No. : ${showValue(student.reg_no)}`, fontSize: 9 },
          { text: 'Height : - cm', fontSize: 9 },
        ],
        [
          { text: 'Weight : - kg', fontSize: 9 },
          { text: `Attendance : ${att ? `${att.present_day}/${att.working_day}` : '-/-'}`, fontSize: 9 },
          { text: '', fontSize: 9 },
          { text: '', fontSize: 9 },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => '#444',
      vLineColor: () => '#444',
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
    margin: [0, 0, 0, 8],
  };
};

// Legal header matches the sample: title + one student row.
// Outer border only — no internal vertical column lines, and no UDISE / Academic Year.
const buildLegalPaperHeaderTable = (student, attendanceByStudent) => {
  const att = attendanceByStudent.get(String(student.reg_no));
  const name = showValue(
    [student.first_name, student.last_name, student.father_name].filter(Boolean).join(' ')
  );
  const info = (text) => ({ text, fontSize: 8, bold: true });
  // Show only one Div value, e.g. "Division A" (add "Division" when DB has just "A")
  const rawDiv = student.divisionInfo?.division_name;
  const divisionLabel =
    rawDiv == null || String(rawDiv).trim() === ''
      ? '-'
      : /^division\b/i.test(String(rawDiv).trim())
        ? String(rawDiv).trim()
        : `Division ${String(rawDiv).trim()}`;

  return {
    table: {
      widths: ['*', '*', 45, 70, 55, 75, 80],
      body: [
        [
          {
            text: 'PROGRESS REPORT',
            bold: true,
            fontSize: 10,
            alignment: 'center',
            colSpan: 7,
          },
          {},
          {},
          {},
          {},
          {},
          {},
        ],
        [
          info(`Name of the Student : ${name}`),
          info(`Date of Birth : ${showDate(student.dob)}`),
          info(`Std : ${showValue(student.classInfo?.class_name)}`),
          info(`Div : ${divisionLabel}`),
          info(`Roll No. : ${showValue(student.rollnumber)}`),
          info(`Reg No. : ${showValue(student.reg_no)}`),
          info(`Attendance : ${att ? `${att.present_day}/${att.working_day}` : '-/-'}`),
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.8,
      // Only left/right outer borders — no vertical lines between fields (same as sample)
      vLineWidth: (i, node) => (i === 0 || i === node.table.widths.length ? 0.8 : 0),
      hLineColor: () => '#000',
      vLineColor: () => '#000',
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
    margin: [0, 0, 0, 6],
  };
};

const loadCoScholasticTitle = async (exam_scheme_id, class_id, term_id, division_id) => {
  const termInfo = await term.findByPk(term_id, { attributes: ['term_name'] });
  const termName = termInfo?.term_name || '';
  const gradeScaleLegend = await sequelize.query(
    `SELECT gsr.grade, gsr.description
     FROM exam_configures ec
     INNER JOIN grade_scales gs ON gs.id = ec.grade_scale_id AND gs.type = 'descriptor'
     INNER JOIN grade_scale_ranges gsr ON gsr.grade_scale_id = gs.id
     WHERE ec.exam_id = :exam_scheme_id
       AND ec.class_id = :class_id
       AND ec.term_id = :term_id
       AND ec.subject_id IN (
         SELECT DISTINCT rmel.subject_id
         FROM result_mark_entry_lists rmel
         INNER JOIN student_co_scholastic_marks csm ON csm.result_mark_entry_list_id = rmel.id
         WHERE rmel.exam_scheme_id = :exam_scheme_id AND rmel.division_id = :division_id
       )
     ORDER BY gsr.sequence ASC, gsr.id ASC`,
    {
      replacements: { exam_scheme_id, class_id, term_id, division_id },
      type: sequelize.QueryTypes.SELECT,
    }
  );
  const uniqueScale = [];
  const seenGrade = new Set();
  for (const row of gradeScaleLegend) {
    const key = String(row.grade || '').toUpperCase();
    if (!key || seenGrade.has(key)) continue;
    seenGrade.add(key);
    uniqueScale.push(`${row.grade}${row.description ? ` - ${row.description}` : ''}`);
  }
  return uniqueScale.length
    ? `Co-Scholastic Area : ${termName} [Grading Scale as follows: ${uniqueScale.join(',')}]`
    : `Co-Scholastic Area : ${termName}`;
};

const loadReportStudents = async (class_id, division_id) => {
  return par_student_personal_information.findAll({
    where: { class: class_id, division: division_id },
    attributes: ['id', 'reg_no', 'rollnumber', 'first_name', 'last_name', 'father_name', 'dob'],
    include: [
      { model: class_master, as: 'classInfo', attributes: ['class_name'] },
      { model: division_master, as: 'divisionInfo', attributes: ['division_name'] },
    ],
    order: [['rollnumber', 'ASC'], ['first_name', 'ASC']],
    raw: true,
    nest: true,
  });
};

const pdfStyles = {
  schoolName: { fontSize: 13, bold: true },
  mainTitle: { fontSize: 14, bold: true },
  tableHeader: {
    fontSize: 8,
    bold: true,
    fillColor: '#e8e8e8',
    alignment: 'center',
  },
  cell: { fontSize: 9.5, bold: true, alignment: 'center' },
  subject: { fontSize: 9, bold: true, alignment: 'left' },
};

const sendPdf = (res, buffer, filename) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Content-Length', buffer.length);
  res.end(buffer);
};

// Request validation + students shared by all three A4 progress reports.
// Returns null after sending the 400/404 response.
const loadProgressReportBase = async (req, res) => {
  const { exam_scheme_id, class_id, term_id, division_id } = req.body;
  if (!exam_scheme_id || !class_id || !term_id || !division_id) {
    res.status(400).json({
      success: false,
      message: 'exam_scheme_id, class_id, term_id and division_id are required',
    });
    return null;
  }

  const students = await loadReportStudents(class_id, division_id);
  if (!students.length) {
    res.status(404).json({ success: false, message: 'No students found for this class and division' });
    return null;
  }

  return { exam_scheme_id, class_id, term_id, division_id, students };
};

// Co-scholastic, personality, remarks, attendance and grade key data: same on every A4 progress report.
const loadProgressReportSections = async ({ exam_scheme_id, class_id, term_id, division_id }) => {
  const coScholasticByStudent = await loadCoScholasticByStudent(exam_scheme_id, division_id);
  const personalityByStudent = await loadPersonalityByStudent(exam_scheme_id);
  const attendanceByStudent = await loadAttendanceByStudent(exam_scheme_id);
  const descriptiveRemarksByStudent = await loadDescriptiveRemarksByStudent(exam_scheme_id);
  const gradeScaleRanges = await loadGradeScaleRanges(exam_scheme_id);
  const coScholasticTitle = await loadCoScholasticTitle(exam_scheme_id, class_id, term_id, division_id);
  return {
    coScholasticByStudent,
    personalityByStudent,
    attendanceByStudent,
    descriptiveRemarksByStudent,
    gradeScaleRanges,
    coScholasticTitle,
  };
};

const buildProgressReportPages = (students, sections, reportTitle, buildMarksTable) =>
  students.flatMap((student, index) => [
    {
      text: reportTitle,
      style: 'mainTitle',
      alignment: 'center',
      margin: [0, 0, 0, 10],
      ...(index > 0 ? { pageBreak: 'before' } : {}),
    },
    buildStudentInfoTable(student, sections.attendanceByStudent),
    buildMarksTable(student),
    buildCoScholasticTable(
      sections.coScholasticByStudent.get(String(student.reg_no)) || [],
      sections.coScholasticTitle
    ),
    buildPersonalityDevelopmentTable(sections.personalityByStudent.get(String(student.reg_no)) || []),
    buildDescriptiveRemarksSection(sections.descriptiveRemarksByStudent.get(String(student.reg_no)) || []),
    buildSignatureSection(),
    ...[buildGradeScaleKeyTable(sections.gradeScaleRanges)].filter(Boolean),
  ]);

const sendProgressReport = async (res, content, filename) => {
  const docDefinition = {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [36, 144, 36, 36],
    content,
    styles: pdfStyles,
    defaultStyle: { fontSize: 9.5, bold: true },
  };
  const buffer = await pdfMake.createPdf(docDefinition).getBuffer();
  return sendPdf(res, buffer, filename);
};

// Marks progress report: full head / sub-component marks table per subject.
const generateResultPdf = async (req, res) => {
  pdfMake.addFonts(Roboto);
  const base = await loadProgressReportBase(req, res);
  if (!base) return;
  const { exam_scheme_id, class_id, term_id, students } = base;

  const assessments = await loadSchemeHeads(exam_scheme_id, class_id, term_id);
  const rowsByStudent = await getStudentMarksRow(exam_scheme_id, students.map((s) => s.id), assessments, class_id, term_id);
  const columnCount = buildMarksHeader(assessments)[0].length;
  const sections = await loadProgressReportSections(base);

  const pageMargins = [36, 144, 36, 36];
  const contentWidth = 595.28 - pageMargins[0] - pageMargins[2];

  const MARKS_SUBJECT_WIDTH = 70;
  const MARKS_CELL_PADDING = 1;
  const marksColumnWidth =
    (contentWidth - MARKS_SUBJECT_WIDTH - columnCount * 0.4) / Math.max(columnCount - 1, 1);
  let longestValue = 3;
  rowsByStudent.forEach((rows) =>
    rows.forEach((row) =>
      row.slice(1).forEach((cell) => {
        if (cell?.colSpan > 1) return;
        longestValue = Math.max(longestValue, String(cell?.text ?? '').length);
      })
    )
  );
  const marksFontSize = Math.max(
    4.5,
    Math.min(9.5, (marksColumnWidth - MARKS_CELL_PADDING * 2) / (0.6 * longestValue))
  );
  const charsThatFit = (width, fontSize) =>
    Math.max(1, Math.floor((width - MARKS_CELL_PADDING * 2) / (0.65 * fontSize)));
  const wrapLongWords = (text, maxChars) =>
    String(text)
      .split(' ')
      .map((word) => {
        if (word.length <= maxChars) return word;
        const parts = [];
        for (let i = 0; i < word.length; i += maxChars) parts.push(word.slice(i, i + maxChars));
        return parts.join('\u200B');
      })
      .join(' ');
  const fitMarksBodyFont = (body) =>
    body.map((row) =>
      row.map((cell, columnIndex) => {
        if (!cell || typeof cell !== 'object' || typeof cell.text !== 'string') return cell;
        const isHeader = cell.style === 'tableHeader';
        const isSubject = cell.style === 'subject';
        const fontSize = isSubject
          ? Math.min(9, marksFontSize + 2)
          : isHeader
            ? Math.min(marksFontSize, 8)
            : marksFontSize;
        const width = columnIndex === 0 ? MARKS_SUBJECT_WIDTH : marksColumnWidth * (cell.colSpan || 1);
        return { ...cell, fontSize, text: wrapLongWords(cell.text, charsThatFit(width, fontSize)) };
      })
    );

  const content = buildProgressReportPages(students, sections, 'PROGRESS REPORT', (student) => ({
    table: {
      headerRows: 3,
      dontBreakRows: true,
      widths: [MARKS_SUBJECT_WIDTH, ...Array(columnCount - 1).fill('*')],
      body: fitMarksBodyFont([
        ...buildMarksHeader(assessments),
        ...(rowsByStudent.get(student.id) || []),
      ]),
    },
    layout: {
      hLineWidth: (i, node) => (i === 0 || i === 3 || i === node.table.body.length ? 0.8 : 0.4),
      vLineWidth: () => 0.4,
      hLineColor: () => '#333',
      vLineColor: () => '#333',
      paddingLeft: () => MARKS_CELL_PADDING,
      paddingRight: () => MARKS_CELL_PADDING,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
  }));

  return sendProgressReport(res, content, 'Progress_Report.pdf');
};

// Total mark + grade progress report: same page as generateResultPdf, but the marks table is only
// SUBJECT | GRAND TOTAL | TOTAL GRADE with GRAND TOTAL and PERCENTAGE rows.
const totalMarkAndGradewiseReport = async (req, res) => {
  pdfMake.addFonts(Roboto);
  const base = await loadProgressReportBase(req, res);
  if (!base) return;
  const { exam_scheme_id, class_id, term_id, students } = base;

  const subjectsByStudent = await loadSubjectGradesByStudent(exam_scheme_id, students.map((s) => s.id), class_id, term_id);
  const sections = await loadProgressReportSections(base);

  const content = buildProgressReportPages(students, sections, 'PROGRESS REPORT', (student) =>
    buildTotalMarkAndGradeTable(subjectsByStudent.get(student.id) || [])
  );
  return sendProgressReport(res, content, 'Total_Mark_And_Grade_Progress_Report.pdf');
};

// Same as totalMarkAndGradewiseReport, plus FORMATIVE TOTAL and SUMMATIVE TOTAL columns.
const formativeSummativeTotalAndGradewiseReport = async (req, res) => {
  pdfMake.addFonts(Roboto);
  const base = await loadProgressReportBase(req, res);
  if (!base) return;
  const { exam_scheme_id, class_id, term_id, students } = base;

  const subjectsByStudent = await loadSubjectGradesByStudent(exam_scheme_id, students.map((s) => s.id), class_id, term_id);
  const sections = await loadProgressReportSections(base);

  const content = buildProgressReportPages(students, sections, 'PROGRESS REPORT', (student) =>
    buildFormativeSummativeTotalAndGradeTable(subjectsByStudent.get(student.id) || [])
  );
  return sendProgressReport(res, content, 'Formative_Summative_Total_And_Grade_Progress_Report.pdf');
};

// Gradewise progress report: SUBJECT | GRADE with GRAND TOTAL and PERCENTAGE rows.
const gradewiseResultPdf = async (req, res) => {
  pdfMake.addFonts(Roboto);
  const base = await loadProgressReportBase(req, res);
  if (!base) return;
  const { exam_scheme_id, class_id, term_id, students } = base;

  const gradewiseByStudent = await loadSubjectGradesByStudent(exam_scheme_id, students.map((s) => s.id), class_id, term_id);
  const sections = await loadProgressReportSections(base);

  const content = buildProgressReportPages(students, sections, 'PROGRESS REPORT', (student) =>
    buildGradewiseMarksTable(gradewiseByStudent.get(student.id) || [])
  );
  return sendProgressReport(res, content, 'Gradewise_Progress_Report.pdf');
};

// Formative-summative progress report: SUBJECT | FORMATIVE | SUMMATIVE | GRADE with OVERALL GRADE.
const generateFormativeSummativeTotalGradeResultPdf = async (req, res) => {
  pdfMake.addFonts(Roboto);
  const base = await loadProgressReportBase(req, res);
  if (!base) return;
  const { exam_scheme_id, class_id, term_id, students } = base;

  const gradewiseByStudent = await loadSubjectGradesByStudent(exam_scheme_id, students.map((s) => s.id), class_id, term_id);
  const sections = await loadProgressReportSections(base);
  const termInfo = await term.findByPk(term_id, { attributes: ['term_name'] });
  const termName = termInfo?.term_name || '';
  const reportTitle = termName ? `PROGRESS REPORT - ${termName}` : 'PROGRESS REPORT';

  const content = buildProgressReportPages(students, sections, reportTitle, (student) =>
    buildFormativeSummativeGradeTable(gradewiseByStudent.get(student.id) || [], sections.gradeScaleRanges)
  );
  return sendProgressReport(res, content, 'Formative_Summative_Grade_Progress_Report.pdf');
};

// LEGAL landscape report: two student cards per page, left marks / right co-scholastic + remarks.
// Marks table is SUBJECT | FORMATIVE | SUMMATIVE | MARKS OBTAINED | GRADE with a PERCENTAGE + GRADE footer.
const legalpapersizedReport = async (req, res) => {
  pdfMake.addFonts(Roboto);

  const { exam_scheme_id, class_id, term_id, division_id } = req.body;
  if (!exam_scheme_id || !class_id || !term_id || !division_id) {
    return res.status(400).json({
      success: false,
      message: 'exam_scheme_id, class_id, term_id and division_id are required',
    });
  }

  const students = await loadReportStudents(class_id, division_id);
  if (!students.length) {
    return res.status(404).json({ success: false, message: 'No students found for this class and division' });
  }

  const gradewiseByStudent = await loadSubjectGradesByStudent(
    exam_scheme_id,
    students.map((s) => s.id),
    class_id,
    term_id
  );
  const coScholasticByStudent = await loadCoScholasticByStudent(exam_scheme_id, division_id);
  const attendanceByStudent = await loadAttendanceByStudent(exam_scheme_id);
  const descriptiveRemarksByStudent = await loadDescriptiveRemarksByStudent(exam_scheme_id);
  const gradeScaleRanges = await loadGradeScaleRanges(exam_scheme_id);
  const coScholasticTitle = await loadCoScholasticTitle(exam_scheme_id, class_id, term_id, division_id);

  const buildCard = (student) => ({
    stack: [
      buildLegalPaperHeaderTable(student, attendanceByStudent),
      (() => {
        // Top-align both sides: co-scholastic/remarks builders default to a top margin for A4 reports
        const marksTable = buildLegalPaperMarksTable(
          gradewiseByStudent.get(student.id) || [],
          gradeScaleRanges
        );
        const coScholastic = buildCoScholasticTable(
          coScholasticByStudent.get(String(student.reg_no)) || [],
          coScholasticTitle
        );
        const remarks = buildDescriptiveRemarksSection(
          descriptiveRemarksByStudent.get(String(student.reg_no)) || []
        );
        marksTable.margin = [0, 0, 0, 0];
        coScholastic.margin = [0, 0, 0, 0];
        remarks.margin = [0, 8, 0, 0];
        return {
          columns: [
            { width: '*', stack: [marksTable] },
            { width: '*', stack: [coScholastic, remarks] },
          ],
          columnGap: 10,
        };
      })(),
    ],
  });

  const content = [];
  for (let i = 0; i < students.length; i += 2) {
    const top = buildCard(students[i]);
    const bottom = students[i + 1] ? buildCard(students[i + 1]) : { text: '' };
    content.push({
      stack: [top, { text: '', margin: [0, 12, 0, 0] }, bottom],
      ...(i > 0 ? { pageBreak: 'before' } : {}),
    });
  }

  const docDefinition = {
    pageSize: 'LEGAL',
    pageOrientation: 'landscape',
    pageMargins: [24, 24, 24, 24],
    content,
    styles: pdfStyles,
    defaultStyle: { fontSize: 8.5, bold: true },
  };

  const buffer = await pdfMake.createPdf(docDefinition).getBuffer();
  return sendPdf(res, buffer, 'Legal_Progress_Report.pdf');
};

const resolveClassWiseLogoPath = (logo) => {
  if (!logo) return null;
  const filename = path.basename(String(logo));
  const relative = String(logo).replace(/^\/+/, '').replace(/^uploads[\\/]/, '');
  const candidates = [
    path.join(CLASSWISE_LOGO_UPLOAD_ROOT, filename),
    path.join(__dirname, '../../../uploads', relative),
    path.join(__dirname, '../../../uploads/classWiseSchools/logos', filename),
    path.join(__dirname, '../../../uploads/classwiseInstitutes/logos', filename),
  ];
  return candidates.find((filePath) => fs.existsSync(filePath)) || null;
};

// Class-wise institute marksheet on LEGAL landscape: subjects as columns, students as rows.
// No student-card header / co-scholastic / remarks. Logo + school_name from classWiseSchools.
const marksinstituelegalpapersizedreport = async (req, res) => {
  pdfMake.addFonts(Roboto);

  const { exam_scheme_id, class_id, term_id, division_id } = req.body;
  if (!exam_scheme_id || !class_id || !term_id || !division_id) {
    return res.status(400).json({
      success: false,
      message: 'exam_scheme_id, class_id, term_id and division_id are required',
    });
  }

  const students = await loadReportStudents(class_id, division_id);
  if (!students.length) {
    return res.status(404).json({ success: false, message: 'No students found for this class and division' });
  }

  const [schoolInfo, scheme, termInfo, classInfo, divisionInfo, gradesByStudent] = await Promise.all([
    classWiseSchool.findOne({
      where: { class_id },
      attributes: ['school_name', 'logo', 'address'],
      raw: true,
    }),
    exam_scheme.findByPk(exam_scheme_id, {
      include: [{ model: exam_name, as: 'examNameInfo', attributes: ['exam_name'] }],
    }),
    term.findByPk(term_id, { attributes: ['term_name'] }),
    class_master.findByPk(class_id, { attributes: ['class_name'] }),
    division_master.findByPk(division_id, { attributes: ['division_name'] }),
    loadSubjectGradesByStudent(exam_scheme_id, students.map((s) => s.id), class_id, term_id),
  ]);

  const subjectColumns = gradesByStudent.get(students[0].id) || [];
  const formativeMax = subjectColumns.find((s) => s.formative_max != null)?.formative_max;
  const summativeMax = subjectColumns.find((s) => s.summative_max != null)?.summative_max;
  const totalMax = subjectColumns.find((s) => s.max != null)?.max;
  // Prefer per-subject maxes when building headers; fall back to first known max for labels
  const subjectsForHeader = subjectColumns.map((subject) => ({
    ...subject,
    formative_max: subject.formative_max != null ? subject.formative_max : formativeMax,
    summative_max: subject.summative_max != null ? subject.summative_max : summativeMax,
    max: subject.max != null ? subject.max : totalMax,
  }));

  const format = (value) => (value == null ? '---' : String(Math.round(Number(value) * 100) / 100));
  const header = (text, extra = {}) => ({
    text,
    style: 'tableHeader',
    fontSize: 6.5,
    alignment: 'center',
    ...extra,
  });
  const cell = (text, extra = {}) => ({
    text: text == null || text === '' ? '---' : String(text),
    style: 'cell',
    fontSize: 6.5,
    bold: true,
    alignment: 'center',
    ...extra,
  });

  const headerTop = [
    header('Roll No', { rowSpan: 2 }),
    header('Name', { rowSpan: 2 }),
  ];
  const headerBottom = [{}, {}];
  subjectsForHeader.forEach((subject) => {
    headerTop.push(header(subject.subject || '-', { colSpan: 3 }));
    headerTop.push({}, {});
    headerBottom.push(
      header(subject.formative_max != null ? `FORMATIVE (${format(subject.formative_max)})` : 'FORMATIVE')
    );
    headerBottom.push(
      header(subject.summative_max != null ? `SUMMATIVE (${format(subject.summative_max)})` : 'SUMMATIVE')
    );
    headerBottom.push(
      header(subject.max != null ? `GRAND TOTAL (${format(subject.max)})` : 'GRAND TOTAL')
    );
  });

  const body = [headerTop, headerBottom];
  students.forEach((student) => {
    const subjectRows = gradesByStudent.get(student.id) || [];
    const bySubjectIdOrder = subjectRows;
    const name = [student.first_name, student.last_name, student.father_name].filter(Boolean).join(' ');
    const row = [
      cell(showValue(student.rollnumber)),
      cell(name || '-', { alignment: 'left', style: 'subject', fontSize: 6.5 }),
    ];
    bySubjectIdOrder.forEach((subject) => {
      row.push(cell(format(subject.formative_obtained)));
      row.push(cell(format(subject.summative_obtained)));
      row.push(cell(format(subject.obtained)));
    });
    // Keep column count stable if a student somehow has fewer subjects
    while (row.length < 2 + subjectsForHeader.length * 3) row.push(cell('---'));
    body.push(row);
  });

  const widths = [28, 90, ...subjectsForHeader.flatMap(() => [28, 28, 32])];
  const logoPath = resolveClassWiseLogoPath(schoolInfo?.logo);
  const schoolName = schoolInfo?.school_name || '-';
  const schoolAddress = schoolInfo?.address || '';
  const examLabel = scheme?.examNameInfo?.exam_name || '-';
  const termLabel = termInfo?.term_name || '-';
  const classLabel = classInfo?.class_name || students[0]?.classInfo?.class_name || '-';
  const divLabel = divisionInfo?.division_name || students[0]?.divisionInfo?.division_name || '-';

  // Built fresh per page: pdfmake mutates header nodes while laying out
  const buildPageHeader = () => ({
    margin: [18, 10, 18, 0],
    stack: [
      {
        columns: [
          logoPath
            ? { image: logoPath, width: 50, height: 50, margin: [0, 0, 8, 0] }
            : { width: 50, text: '' },
          {
            width: '*',
            stack: [
              { text: schoolName, style: 'schoolName', alignment: 'center', fontSize: 14 },
              ...(schoolAddress
                ? [{ text: schoolAddress, alignment: 'center', fontSize: 8, margin: [0, 2, 0, 0] }]
                : []),
            ],
            margin: [0, 8, 0, 0],
          },
          { width: 50, text: '' },
        ],
        margin: [0, 0, 0, 6],
      },
      {
        columns: [
          { text: `Exam : ${examLabel}`, fontSize: 8, bold: true },
          { text: `Term : ${termLabel}`, fontSize: 8, bold: true, alignment: 'center' },
          { text: `Class : ${classLabel}`, fontSize: 8, bold: true, alignment: 'center' },
          { text: `Div : ${divLabel}`, fontSize: 8, bold: true, alignment: 'right' },
        ],
      },
    ],
  });

  const docDefinition = {
    pageSize: 'LEGAL',
    pageOrientation: 'landscape',
    // Top margin leaves room for the repeating school header on every page
    pageMargins: [18, 90, 18, 18],
    header: () => buildPageHeader(),
    content: [
      {
        table: {
          headerRows: 2,
          dontBreakRows: true,
          widths,
          body,
        },
        layout: {
          hLineWidth: (i, node) => (i === 0 || i === 2 || i === node.table.body.length ? 0.8 : 0.4),
          vLineWidth: () => 0.4,
          hLineColor: () => '#333',
          vLineColor: () => '#333',
          paddingLeft: () => 2,
          paddingRight: () => 2,
          paddingTop: () => 2,
          paddingBottom: () => 2,
        },
      },
    ],
    styles: pdfStyles,
    defaultStyle: { fontSize: 7, bold: true },
  };

  const buffer = await pdfMake.createPdf(docDefinition).getBuffer();
  return sendPdf(res, buffer, 'Institute_Marks_Legal_Report.pdf');
};

// Subject-wise topper report: top 5 students per subject by that term's total_obtained.
// Logo + school_name from classWiseSchools. No co-scholastic / descriptive remarks.
const subjectWiseTopperReport = async (req, res) => {
  pdfMake.addFonts(Roboto);

  const { exam_scheme_id, class_id, term_id, division_id } = req.body;
  if (!exam_scheme_id || !class_id || !term_id || !division_id) {
    return res.status(400).json({
      success: false,
      message: 'exam_scheme_id, class_id, term_id and division_id are required',
    });
  }

  const students = await loadReportStudents(class_id, division_id);
  if (!students.length) {
    return res.status(404).json({ success: false, message: 'No students found for this class and division' });
  }

  const [schoolInfo, scheme, termInfo, classInfo, divisionInfo, gradesByStudent] = await Promise.all([
    classWiseSchool.findOne({
      where: { class_id },
      attributes: ['school_name', 'logo', 'address'],
      raw: true,
    }),
    exam_scheme.findByPk(exam_scheme_id, {
      include: [{ model: exam_name, as: 'examNameInfo', attributes: ['exam_name'] }],
    }),
    term.findByPk(term_id, { attributes: ['term_name'] }),
    class_master.findByPk(class_id, { attributes: ['class_name'] }),
    division_master.findByPk(division_id, { attributes: ['division_name'] }),
    loadSubjectGradesByStudent(exam_scheme_id, students.map((s) => s.id), class_id, term_id),
  ]);

  const subjectOrder = gradesByStudent.get(students[0].id) || [];
  const topperRows = [];

  subjectOrder.forEach((subjectMeta) => {
    const ranked = students
      .map((student) => {
        const subjectRow = (gradesByStudent.get(student.id) || []).find(
          (row) => row.subject === subjectMeta.subject
        );
        return {
          subject: subjectMeta.subject,
          student,
          obtained: subjectRow?.obtained == null ? null : Number(subjectRow.obtained),
          max: subjectRow?.max == null ? null : Number(subjectRow.max),
        };
      })
      .filter((row) => row.obtained != null)
      .sort((a, b) => b.obtained - a.obtained)
      .slice(0, 5);

    ranked.forEach((row) => topperRows.push(row));
  });

  const format = (value) =>
    value == null || Number.isNaN(Number(value))
      ? '-'
      : String(Math.round(Number(value) * 100) / 100);
  const header = (text) => ({ text, style: 'tableHeader', fontSize: 9, alignment: 'center' });
  const cell = (text, extra = {}) => ({
    text: text == null || text === '' ? '-' : String(text),
    style: 'cell',
    fontSize: 9,
    bold: true,
    alignment: 'center',
    ...extra,
  });

  const termLabel = termInfo?.term_name || 'TERM';
  const body = [[
    header('SUBJECT'),
    header('NAME OF STUDENT'),
    header(termLabel),
    header('GRAND TOTAL'),
    header('PERCENTAGE'),
  ]];

  topperRows.forEach((row) => {
    const name = [row.student.first_name, row.student.last_name, row.student.father_name]
      .filter(Boolean)
      .join(' ');
    // One term only: GRAND TOTAL is that term's total obtained
    const percentage =
      row.obtained != null && row.max ? `${format((row.obtained / row.max) * 100)} %` : '-';
    body.push([
      cell(row.subject, { alignment: 'left', style: 'subject' }),
      cell(name || '-', { alignment: 'left', style: 'subject' }),
      cell(format(row.obtained)),
      cell(format(row.obtained)),
      cell(percentage),
    ]);
  });

  if (topperRows.length === 0) {
    body.push([cell('-'), cell('-'), cell('-'), cell('-'), cell('-')]);
  }

  const logoPath = resolveClassWiseLogoPath(schoolInfo?.logo);
  const schoolName = schoolInfo?.school_name || '-';
  const schoolAddress = schoolInfo?.address || '';
  const examLabel = scheme?.examNameInfo?.exam_name || '-';
  const classLabel = classInfo?.class_name || students[0]?.classInfo?.class_name || '-';
  const divLabel = divisionInfo?.division_name || students[0]?.divisionInfo?.division_name || '-';

  const buildPageHeader = () => ({
    margin: [30, 12, 30, 0],
    stack: [
      {
        columns: [
          logoPath
            ? { image: logoPath, width: 55, height: 55, margin: [0, 0, 8, 0] }
            : { width: 55, text: '' },
          {
            width: '*',
            stack: [
              { text: schoolName, style: 'schoolName', alignment: 'center', fontSize: 14 },
              ...(schoolAddress
                ? [{ text: schoolAddress, alignment: 'center', fontSize: 8, margin: [0, 2, 0, 0] }]
                : []),
            ],
            margin: [0, 10, 0, 0],
          },
          { width: 55, text: '' },
        ],
        margin: [0, 0, 0, 8],
      },
      {
        columns: [
          {
            stack: [
              { text: `Term : ${termLabel}`, fontSize: 9, bold: true },
            ],
          },
          {
            stack: [
              { text: `Exam : ${examLabel}`, fontSize: 9, bold: true, alignment: 'right' },
              { text: `Class : ${classLabel}   Div : ${divLabel}`, fontSize: 9, bold: true, alignment: 'right' },
            ],
          },
        ],
        margin: [0, 0, 0, 6],
      },
      {
        text: 'Subject Wise Topper Report',
        alignment: 'center',
        bold: true,
        fontSize: 12,
        margin: [0, 0, 0, 0],
      },
    ],
  });

  const docDefinition = {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [30, 120, 30, 30],
    header: () => buildPageHeader(),
    content: [
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['*', '*', 55, 60, 60],
          body,
        },
        layout: {
          hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
          vLineWidth: () => 0.6,
          hLineColor: () => '#000',
          vLineColor: () => '#000',
          paddingLeft: () => 4,
          paddingRight: () => 4,
          paddingTop: () => 3,
          paddingBottom: () => 3,
        },
      },
    ],
    styles: pdfStyles,
    defaultStyle: { fontSize: 9, bold: true },
  };

  const buffer = await pdfMake.createPdf(docDefinition).getBuffer();
  return sendPdf(res, buffer, 'Subject_Wise_Topper_Report.pdf');
};

module.exports = {
  generateResultPdf,
  gradewiseResultPdf,
  generateFormativeSummativeTotalGradeResultPdf,
  totalMarkAndGradewiseReport,
  formativeSummativeTotalAndGradewiseReport,
  legalpapersizedReport,
  marksinstituelegalpapersizedreport,
  subjectWiseTopperReport,
};
