const asyncHandler = require('express-async-handler');
const {
  result_attendance,
  exam_scheme,
  exam_name,
  month,
  par_student_personal_information,
} = require('../../models');
const { toNumberOrNull, getQueryValue } = require('./examHelper');
const { getDataTable } = require('../../helper');
const ExcelJS = require('exceljs');

const include = [
  {
    model: exam_scheme,
    as: 'scheme',
    attributes: ['id', 'exam_name_id', 'class_id', 'term_id'],
    include: [{ model: exam_name, as: 'examNameInfo', attributes: ['id', 'exam_name'] }],
  },
  {
    model: month,
    as: 'monthInfo',
    attributes: ['id', 'month_name'],
  },
  {
    model: par_student_personal_information,
    as: 'student',
    attributes: ['id', 'reg_no', 'rollnumber', 'first_name', 'last_name', 'father_name'],
  },
];

const resultAttendanceController = {
  create: asyncHandler(async (req, res) => {

    if (!req.file?.buffer) {
      throw new Error('Excel file is required');
    }
    const exam_scheme_id = toNumberOrNull(req.body.exam_scheme_id);
    if (!exam_scheme_id) throw new Error('exam_scheme_id is required');

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer);
    const sheet = workbook.getWorksheet('Working Days');
    if (!sheet) throw new Error("Sheet 'Working Days' not found");
    const FIXED = 5;          // RegNo..RollNo
    const HEADER_END = 2;     // rows 1-2 are headers
    const dataStart = 3;

    // Row 1 has month names in merged cells (start of each pair: 6, 8, 10...)
    // Row 2 has "Present Days" / "Working Days"
    const months = []; // [{ month_name, presentCol, workingCol }]

    for (let col = FIXED + 1; col <= sheet.columnCount; col += 2) {
      const monthName = String(sheet.getCell(1, col).value ?? "").trim();
      const sub1 = String(sheet.getCell(2, col).value ?? "").trim();
      const sub2 = String(sheet.getCell(2, col + 1).value ?? "").trim();

      if (!monthName) continue;
      // expect sub1 === "Present Days", sub2 === "Working Days"
      months.push({
        month_name: monthName,
        presentCol: col,
        workingCol: col + 1,
      });
    }

    const monthIds = await Promise.all(
      months.map(async (m) => {
        const monthInfo = await month.findOne({
          where: { month_name: m.month_name },
          attributes: ['id'],
        });
        if (!monthInfo) throw new Error(`Month "${m.month_name}" not found`);
        return {
          month_id: monthInfo.id,
          presentCol: m.presentCol,
          workingCol: m.workingCol,
        };
      })
    );
    const scheme = await exam_scheme.findByPk(exam_scheme_id, { attributes: ['id'] });
    if (!scheme) throw new Error(`Exam scheme ${exam_scheme_id} not found`);

    // One DB row per student per month
    const rows = [];
    for (let r = dataStart; r <= sheet.rowCount; r++) {
      const regNo = sheet.getCell(r, 1).value;
      if (regNo === null || regNo === undefined || regNo === '') continue;

      for (const m of monthIds) {
        rows.push({
          exam_scheme_id,
          reg_no: regNo,
          month_id: m.month_id,
          present_day: Number(sheet.getCell(r, m.presentCol).value) || 0,
          working_day: Number(sheet.getCell(r, m.workingCol).value) || 0,
        });
      }
    }

    if (!rows.length) {
      throw new Error('No attendance rows found in the sheet');
    }

    await result_attendance.bulkCreate(rows, {
      updateOnDuplicate: ['present_day', 'working_day', 'updatedAt'],
    });

    const data = await result_attendance.findAll({
      where: {
        exam_scheme_id,
        reg_no: [...new Set(rows.map((row) => row.reg_no))],
        month_id: [...new Set(rows.map((row) => row.month_id))],
      },
      include,
      order: [
        ['reg_no', 'ASC'],
        ['month_id', 'ASC'],
      ],
    });

    res.status(201).json({
      success: true,
      message: `${data.length} result attendance row(s) saved`,
      count: data.length,
      data,
    });
  }),

  getAll: asyncHandler(async (req, res) => {
    const where = {};
    for (const field of ['exam_scheme_id', 'month_id']) {
      const value = toNumberOrNull(
        getQueryValue(req.query, field) ||
          getQueryValue(req.query, field === 'exam_scheme_id' ? 'examSchemeId' : 'monthId')
      );
      if (value) where[field] = value;
    }

    const reg_no = toNumberOrNull(
      getQueryValue(req.query, 'reg_no') || getQueryValue(req.query, 'regNo')
    );
    if (reg_no) where.reg_no = reg_no;

    const class_id = toNumberOrNull(
      getQueryValue(req.query, 'class_id') || getQueryValue(req.query, 'classId')
    );
    const division_id = toNumberOrNull(
      getQueryValue(req.query, 'division_id') || getQueryValue(req.query, 'divisionId')
    );

    const studentWhere = {};
    if (class_id) studentWhere.class = class_id;
    if (division_id) studentWhere.division = division_id;
    const hasStudentFilter = Object.keys(studentWhere).length > 0;

    const queryInclude = include.map((item) => {
      if (item.as !== 'student') return item;
      return {
        ...item,
        where: hasStudentFilter ? studentWhere : undefined,
        required: hasStudentFilter,
      };
    });

    const result = await getDataTable(
      req,
      result_attendance,
      [
        'reg_no',
        '$student.first_name$',
        '$student.last_name$',
        '$monthInfo.month_name$',
        '$scheme.examNameInfo.exam_name$',
      ],
      where,
      queryInclude
    );
    res.json(result);
  }),
};

module.exports = resultAttendanceController;
