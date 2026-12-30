const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const { Op, fn, col, where: sqlWhere } = require('sequelize');
const fs = require('fs');
const path = require('path');
const {
  visitor: Visitor,
  visitor_visit: VisitorVisit,
  StaffRegistration,
  institute,
} = require('../../models');
const { UPLOAD_ROOT } = require('../../middlewares/multerConfig');
const { getStaffId, getStaffName } = require('../../utils/visitorHelper');

const VISITOR_ATTRIBUTES = ['id', 'fullname', 'company_name', 'mobile_no', 'email_id', 'address', 'photo'];

const toMeetInclude = {
  model: StaffRegistration,
  as: 'toMeetStaff',
  required: false,
  attributes: ['id', 'firstname', 'surname'],
};

function visitorInclude(attributes = VISITOR_ATTRIBUTES) {
  return {
    model: Visitor,
    as: 'visitor',
    required: false,
    attributes,
  };
}

function sendError(res, error, message) {
  console.error(message, error);

  return res.status(500).json({
    status: false,
    message,
  });
}

function badRequest(res, message) {
  return res.status(400).json({
    status: false,
    message,
  });
}

function isValidId(id) {
  return Number.isSafeInteger(id) && id > 0;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function findStaffIdsByName(text) {
  const staff = await StaffRegistration.findAll({
    where: sqlWhere(
      fn('CONCAT_WS', ' ', col('firstname'), col('surname')),
      { [Op.like]: `%${text}%` }
    ),
    attributes: ['id'],
    raw: true,
  });

  return staff.map((item) => item.id);
}

async function buildVisitFilters(query) {
  const { from_date, to_date, visitor_id, visit_status, search, to_meet, gate_no } = query;
  const where = {};

  if (from_date && !validDate(from_date)) {
    return { error: 'Invalid from_date. Use YYYY-MM-DD.' };
  }

  if (to_date && !validDate(to_date)) {
    return { error: 'Invalid to_date. Use YYYY-MM-DD.' };
  }

  if (from_date && to_date && from_date > to_date) {
    return { error: 'From date cannot be after To date.' };
  }

  // Date filter includes the complete selected To Date.
  if (from_date || to_date) {
    where.in_date_time = {};

    if (from_date) {
      where.in_date_time[Op.gte] = `${from_date} 00:00:00`;
    }

    if (to_date) {
      const nextDate = new Date(`${to_date}T00:00:00.000Z`);
      nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      where.in_date_time[Op.lt] = `${nextDate.toISOString().slice(0, 10)} 00:00:00`;
    }
  }

  if (visitor_id !== undefined && visitor_id !== '') {
    const id = Number(visitor_id);

    if (!isValidId(id)) {
      return { error: 'Invalid visitor ID.' };
    }

    where.visitor_id = id;
  }

  if (visit_status === 'inside') {
    where.out_date_time = { [Op.is]: null };
  } else if (visit_status === 'out') {
    where.out_date_time = { [Op.not]: null };
  } else if (visit_status) {
    return { error: 'Invalid visit status.' };
  }

  // Accept either a staff ID or part of the staff name.
  if (typeof to_meet === 'string' && to_meet.trim()) {
    const value = to_meet.trim();
    where.to_meet = /^\d+$/.test(value)
      ? Number(value)
      : { [Op.in]: await findStaffIdsByName(value) };
  }

  if (typeof gate_no === 'string' && gate_no.trim()) {
    where.gate_no = { [Op.like]: `%${gate_no.trim()}%` };
  }

  const searchText = String(search || '').trim();

  if (searchText) {
    const like = { [Op.like]: `%${searchText}%` };
    const staffIds = await findStaffIdsByName(searchText);

    const searchConditions = [
      { meeting_purpose: like },
      { vehicle_number: like },
      { gate_no: like },
      { remarks: like },
      { '$visitor.fullname$': like },
      { '$visitor.company_name$': like },
      { '$visitor.mobile_no$': like },
    ];

    if (staffIds.length > 0) {
      searchConditions.unshift({ to_meet: { [Op.in]: staffIds } });
    }

    where[Op.and] = [{ [Op.or]: searchConditions }];
  }

  return { where };
}

function resolveUploadPath(fileValue, folder = '') {
  if (!fileValue) return null;

  const value = String(fileValue).replace(/\\/g, '/');
  const relativePath = value.replace(/^.*?uploads\//i, '').replace(/^\/+/, '');

  if (!relativePath || relativePath.split('/').some((part) => part === '..')) {
    return null;
  }

  const allowedRoot = path.resolve(UPLOAD_ROOT, folder);
  const candidate = path.resolve(allowedRoot, relativePath);

  if (candidate !== allowedRoot && !candidate.startsWith(allowedRoot + path.sep)) {
    return null;
  }

  try {
    return fs.existsSync(candidate) && fs.statSync(candidate).isFile() ? candidate : null;
  } catch {
    return null;
  }
}

const visitorVisitController = {
  getVisitorsForDropDown: async (req, res) => {
    try {
      const visitors = await Visitor.findAll({
        attributes: ['id', 'fullname', 'company_name', 'mobile_no', 'email_id', 'address'],
        order: [['fullname', 'ASC']],
      });

      return res.status(200).json({
        status: true,
        visitors,
      });
    } catch (error) {
      return sendError(res, error, 'Unable to fetch visitors.');
    }
  },

  createVisitorVisit: async (req, res) => {
    try {
      const body = req.body || {};
      const visitorId = Number(body.visitor_id);
      const toMeetValue = String(body.to_meet ?? '').trim();
      const in_date_time = body.in_date_time;

      if (!Number.isInteger(visitorId) || visitorId <= 0) {
        return badRequest(res, 'Please select a valid visitor.');
      }

      if (!toMeetValue) {
        return badRequest(res, 'Person to meet is required.');
      }

      const to_meet = Number(toMeetValue);

      if (!isValidId(to_meet)) {
        return badRequest(res, 'Please select a valid person to meet.');
      }

      if (!in_date_time || !Number.isFinite(Date.parse(in_date_time))) {
        return badRequest(res, 'A valid entry date and time is required.');
      }

      const visitorRecord = await Visitor.findByPk(visitorId);

      if (!visitorRecord) {
        return res.status(404).json({
          status: false,
          message: 'Selected visitor was not found.',
        });
      }

      const staff = await StaffRegistration.findByPk(to_meet, { attributes: ['id'] });

      if (!staff) {
        return res.status(404).json({
          status: false,
          message: 'Selected person to meet was not found.',
        });
      }

      const meeting_purpose = String(body.meeting_purpose || '').trim();
      const vehicle_number = String(body.vehicle_number || '').trim();
      const gate_no = String(body.gate_no || '').trim();
      const remarks = String(body.remarks || '').trim();

      if (
        meeting_purpose.length > 255 ||
        vehicle_number.length > 50 ||
        gate_no.length > 50 ||
        remarks.length > 255
      ) {
        return badRequest(res, 'One or more fields exceed the allowed length.');
      }

      const visit = await VisitorVisit.create({
        visitor_id: visitorId,
        in_date_time: new Date(in_date_time),
        to_meet,
        meeting_purpose: meeting_purpose || null,
        vehicle_number: vehicle_number || null,
        gate_no: gate_no || null,
        remarks: remarks || null,
        added_by: await getStaffId(req),
      });

      return res.status(201).json({
        status: true,
        message: 'Visitor visit added successfully.',
        visit,
      });
    } catch (error) {
      return sendError(res, error, 'Unable to save visitor visit.');
    }
  },

  getVisitorVisitsReport: async (req, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const requestedLimit = parseInt(req.query.limit, 10) || 25;
      const limit = [1, 5, 10, 25, 50, 100].includes(requestedLimit) ? requestedLimit : 25;
      const offset = (page - 1) * limit;

      const { where, error } = await buildVisitFilters(req.query);
      if (error) return badRequest(res, error);

      const result = await VisitorVisit.findAndCountAll({
        where,
        include: [visitorInclude()],
        limit,
        offset,
        order: [['in_date_time', 'DESC']],
        distinct: true,
      });

      const BASE_URL = `${req.protocol}://${req.get('host')}`;

      const records = result.rows.map((record) => {
        const visit = record.toJSON();
        if (visit.visitor) {
          visit.visitor.photo = visit.visitor.photo
            ? `${BASE_URL}/uploads/visitors/${visit.visitor.photo}`
            : null;
        }
        return visit;
      });

      const total = Array.isArray(result.count) ? result.count.length : Number(result.count);
      const totalPages = Math.ceil(total / limit);

      return res.status(200).json({
        status: true,
        message: 'Visitor visits report fetched successfully.',
        data: records,
        total,
        page,
        limit,
        total_pages: totalPages,
        from: total > 0 ? offset + 1 : 0,
        to: total > 0 ? offset + records.length : 0,
      });
    } catch (error) {
      console.error('getVisitorVisitsReport error:', error);

      return res.status(500).json({
        status: false,
        message: 'Unable to fetch visitor visits report.',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  },

  getVisitorsForReport: async (req, res) => {
    try {
      const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 500));

      const visitors = await Visitor.findAll({
        attributes: ['id', 'fullname', 'company_name', 'mobile_no'],
        order: [['fullname', 'ASC']],
        limit,
      });

      return res.status(200).json({
        status: true,
        message: 'Visitors fetched successfully.',
        data: visitors,
      });
    } catch (error) {
      console.error('getVisitorsForReport error:', error);

      return res.status(500).json({
        status: false,
        message: 'Unable to fetch visitors.',
      });
    }
  },

  getVisitorVisitDetails: async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!isValidId(id)) {
        return badRequest(res, 'Invalid visitor visit ID.');
      }

      const visit = await VisitorVisit.findByPk(id, { include: [visitorInclude()] });

      if (!visit) {
        return res.status(404).json({
          status: false,
          message: 'Visitor visit not found.',
        });
      }

      return res.status(200).json({
        status: true,
        message: 'Visitor visit details fetched successfully.',
        data: visit,
      });
    } catch (error) {
      console.error('getVisitorVisitDetails error:', error);

      return res.status(500).json({
        status: false,
        message: 'Unable to fetch visitor visit details.',
      });
    }
  },

  markVisitorOut: async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!isValidId(id)) {
        return badRequest(res, 'Invalid visitor visit ID.');
      }

      const visit = await VisitorVisit.findByPk(id);

      if (!visit) {
        return res.status(404).json({
          status: false,
          message: 'Visitor visit not found.',
        });
      }

      if (visit.out_date_time) {
        return badRequest(res, 'Visitor has already been checked out.');
      }

      const checkoutTime = new Date();

      const [updatedCount] = await VisitorVisit.update(
        { out_date_time: checkoutTime },
        { where: { id, out_date_time: { [Op.is]: null } } }
      );

      if (updatedCount === 0) {
        return res.status(409).json({
          status: false,
          message: 'Visit was already checked out. Refresh the report.',
        });
      }

      return res.status(200).json({
        status: true,
        message: 'Visitor marked out successfully.',
        out_date_time: checkoutTime,
        data: {
          id,
          out_date_time: checkoutTime,
        },
      });
    } catch (error) {
      console.error('markVisitorOut error:', error);

      return res.status(500).json({
        status: false,
        message: 'Unable to mark visitor out.',
      });
    }
  },

  exportVisitorVisitsExcel: async (req, res) => {
    try {
      const { where, error } = await buildVisitFilters(req.query);
      if (error) return badRequest(res, error);

      const visits = await VisitorVisit.findAll({
        where,
        include: [
          visitorInclude(['id', 'fullname', 'company_name', 'mobile_no', 'email_id']),
          toMeetInclude,
        ],
        order: [['in_date_time', 'DESC']],
      });

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Visitor Visits');

      worksheet.columns = [
        { header: 'Visit ID', key: 'id', width: 12 },
        { header: 'Visitor Name', key: 'name', width: 25 },
        { header: 'Company', key: 'company', width: 25 },
        { header: 'Mobile', key: 'mobile', width: 16 },
        { header: 'Email', key: 'email', width: 28 },
        { header: 'Person To Meet', key: 'to_meet', width: 22 },
        { header: 'Purpose', key: 'purpose', width: 28 },
        { header: 'In Date & Time', key: 'in_time', width: 22 },
        { header: 'Out Date & Time', key: 'out_time', width: 22 },
        { header: 'Vehicle Number', key: 'vehicle', width: 18 },
        { header: 'Gate No.', key: 'gate', width: 12 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Remarks', key: 'remarks', width: 30 },
      ];

      worksheet.getRow(1).font = { bold: true };
      worksheet.views = [{ state: 'frozen', ySplit: 1 }];

      for (const item of visits) {
        const visit = item.toJSON();
        const visitor = visit.visitor || {};

        worksheet.addRow({
          id: visit.id ?? '',
          name: visitor.fullname || '',
          company: visitor.company_name || '',
          mobile: visitor.mobile_no || '',
          email: visitor.email_id || '',
          to_meet: getStaffName(visit.toMeetStaff),
          purpose: visit.meeting_purpose || '',
          in_time: visit.in_date_time || '',
          out_time: visit.out_date_time || '',
          vehicle: visit.vehicle_number || '',
          gate: visit.gate_no || '',
          status: visit.out_date_time ? 'Out' : 'Inside',
          remarks: visit.remarks || '',
        });
      }

      worksheet.autoFilter = {
        from: 'A1',
        to: 'M1',
      };

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="visitor-visits-${new Date().toISOString().slice(0, 10)}.xlsx"`
      );

      await workbook.xlsx.write(res);
      return res.end();
    } catch (error) {
      console.error('exportVisitorVisitsExcel error:', error);

      if (!res.headersSent) {
        return res.status(500).json({
          status: false,
          message: 'Unable to export visitor visits.',
        });
      }
    }
  },

  printVisitorVisit: async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!isValidId(id)) {
        return res.status(400).send('Invalid visitor visit ID.');
      }

      const visit = await VisitorVisit.findByPk(id, {
        include: [
          visitorInclude(['fullname', 'company_name', 'mobile_no', 'email_id', 'address']),
          toMeetInclude,
        ],
      });

      if (!visit) {
        return res.status(404).send('Visitor visit not found.');
      }

      const data = visit.toJSON();
      const visitor = data.visitor || {};

      const escapeHtml = (value) =>
          String(value ?? "-").replace(/[&<>"']/g, (char) => ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
          })[char]);

      const field = (label, value) => `
          <div class="field">
              <strong>${escapeHtml(label)}</strong>
              <div>${escapeHtml(value || "-")}</div>
          </div>
      `;

      const status = data.out_date_time ? "Out" : "Inside";

      return res.status(200).type("html").send(`
          <!DOCTYPE html>
          <html lang="en">
          <head>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>Visitor Visit #${escapeHtml(data.id)}</title>
              <style>
                  body {
                      font-family: Arial, sans-serif;
                      margin: 30px auto;
                      max-width: 850px;
                      padding: 20px;
                      color: #222;
                  }
                  h2 { text-align: center; }
                  .grid {
                      display: grid;
                      grid-template-columns: 1fr 1fr;
                      gap: 18px;
                  }
                  .field {
                      border-bottom: 1px solid #ddd;
                      padding: 8px 0;
                      overflow-wrap: anywhere;
                  }
                  .field strong {
                      display: block;
                      margin-bottom: 6px;
                      color: #555;
                  }
                  .actions {
                      text-align: center;
                      margin: 25px 0;
                  }
                  button {
                      padding: 10px 20px;
                      cursor: pointer;
                  }
                  @media print {
                      .actions { display: none; }
                      body { margin: 0; padding: 10px; }
                  }
                  @media (max-width: 600px) {
                      .grid { grid-template-columns: 1fr; }
                  }
              </style>
          </head>
          <body>
              <h2>Visitor Visit Report</h2>
              <p style="text-align:center">
                  Visit ID: ${escapeHtml(data.id)}
                  | Status: ${escapeHtml(status)}
              </p>

              <div class="grid">
                  ${field("Visitor Name", visitor.fullname || data.fullname || data.visitor_name)}
                  ${field("Company", visitor.company_name || data.company_name)}
                  ${field("Mobile", visitor.mobile_no || data.mobile_no)}
                  ${field("Email", visitor.email_id || data.email_id)}
                  ${field("Address", visitor.address || data.address)}
                  ${field("Person To Meet", getStaffName(data.toMeetStaff))}
                  ${field("Meeting Purpose", data.meeting_purpose)}
                  ${field("In Date & Time", data.in_date_time)}
                  ${field("Out Date & Time", data.out_date_time)}
                  ${field("Vehicle Number", data.vehicle_number)}
                  ${field("Gate Number", data.gate_no)}
                  ${field("Remarks", data.remarks)}
              </div>

              <div class="actions">
                  <button onclick="window.print()">Print</button>
              </div>
          </body>
          </html>
      `);
    } catch (error) {
      console.error('printVisitorVisit error:', error);

      return res.status(500).send('Unable to print visitor visit.');
    }
  },

  downloadVisitorVisitsReportPDF: async (req, res) => {
    try {
      const { from_date, to_date } = req.query;
      const { where, error } = await buildVisitFilters(req.query);
      if (error) return badRequest(res, error);

      const visits = await VisitorVisit.findAll({
        where,
        include: [visitorInclude(), toMeetInclude],
        order: [['in_date_time', 'DESC']],
        subQuery: false,
      });

      const school = await institute.findOne({ raw: true });
      const schoolName = school?.name || process.env.SCHOOL_NAME || 'School Name';
      const schoolLogoPath = resolveUploadPath(school?.logo, '');

      const generatedAt = new Date();

      const formatDateTime = (value) => {
          if (!value) return "-";

          const date = new Date(value);

          if (Number.isNaN(date.getTime())) {
              return String(value);
          }

          return date.toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
          });
      };

      const cleanText = (value) =>
          String(value ?? "-")
              .replace(/[\r\n\t]+/g, " ")
              .trim() || "-";

      const doc = new PDFDocument({
          size: "A4",
          layout: "landscape",
          margins: {
              top: 35,
              bottom: 42,
              left: 20,
              right: 20,
          },
          bufferPages: true,
          info: {
              Title: "Visitor Visits Report",
              Author: schoolName,
              Subject: "Visitor visit records",
              CreationDate: generatedAt,
          },
      });

      const filename = `visitor-visits-report-${generatedAt
          .toISOString()
          .slice(0, 10)}.pdf`;

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
          "Content-Disposition",
          `attachment; filename="${filename}"`
      );

      doc.pipe(res);

      const pageWidth =
          doc.page.width -
          doc.page.margins.left -
          doc.page.margins.right;

      const tableLeft = doc.page.margins.left;
      const tableBottom =
          doc.page.height - doc.page.margins.bottom;

      const footerDate = generatedAt.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
      });

      // Visitor photo and additional report columns.
      const columns = [
          { label: "#", key: "index", width: 24 },
          { label: "Photo", key: "photo", width: 48 },
          { label: "Visitor", key: "visitor", width: 78 },
          { label: "Company", key: "company", width: 66 },
          { label: "Mobile", key: "mobile", width: 58 },
          { label: "Person To Meet", key: "toMeet", width: 70 },
          { label: "Purpose", key: "purpose", width: 74 },
          { label: "Vehicle No.", key: "vehicle", width: 58 },
          { label: "Check In", key: "checkIn", width: 78 },
          { label: "Check Out", key: "checkOut", width: 78 },
          { label: "Gate", key: "gate", width: 30 },
          { label: "Status", key: "status", width: 52 },
          { label: "Remarks", key: "remarks", width: 75 },
      ];

      const originalWidth = columns.reduce(
          (sum, column) => sum + column.width,
          0
      );

      columns.forEach((column) => {
          column.width =
              (column.width / originalWidth) * pageWidth;
      });

      const drawPageHeader = () => {
          // School logo on the left.
          if (schoolLogoPath) {
              try {
                  doc.image(schoolLogoPath, tableLeft, 1, {
                      fit: [90, 90],
                      align: "center",
                      valign: "center",
                  });
              } catch (error) {
                  console.error(
                      "Unable to load school logo:",
                      error.message
                  );
              }
          }

          // School name centered on the page.
          doc
              .font("Helvetica-Bold")
              .fontSize(17)
              .fillColor("#17365D")
              .text(schoolName, tableLeft, 23, {
                  width: pageWidth,
                  align: "center",
                  lineBreak: false,
                  ellipsis: true,
              });

          doc
              .font("Helvetica-Bold")
              .fontSize(11)
              .fillColor("#222222")
              .text("VISITOR VISITS REPORT", tableLeft, 47, {
                  width: pageWidth,
                  align: "center",
                  lineBreak: false,
              });

          doc
              .font("Helvetica")
              .fontSize(8)
              .fillColor("#555555")
              .text(
                  `Period: ${from_date || "All dates"} to ${to_date || "All dates"} | Total Records: ${visits.length}`,
                  tableLeft,
                  63,
                  {
                      width: pageWidth,
                      align: "center",
                      lineBreak: false,
                      ellipsis: true,
                  }
              );

          doc
              .moveTo(tableLeft, 79)
              .lineTo(tableLeft + pageWidth, 79)
              .strokeColor("#AAB7C4")
              .lineWidth(0.7)
              .stroke();
      };

      let y = 87;

      const drawTableHeader = () => {
          const headerHeight = 23;

          doc
              .rect(tableLeft, y, pageWidth, headerHeight)
              .fill("#17365D");

          let x = tableLeft;

          columns.forEach((column) => {
              doc
                  .font("Helvetica-Bold")
                  .fontSize(6.5)
                  .fillColor("#FFFFFF")
                  .text(column.label, x + 2, y + 7, {
                      width: column.width - 4,
                      height: 10,
                      lineBreak: false,
                      ellipsis: true,
                  });

              x += column.width;
          });

          y += headerHeight;
      };

      const drawNewPage = () => {
          doc.addPage();
          drawPageHeader();
          y = 87;
          drawTableHeader();
      };

      drawPageHeader();
      drawTableHeader();

      if (visits.length === 0) {
          doc
              .font("Helvetica")
              .fontSize(10)
              .fillColor("#666666")
              .text(
                  "No visitor visits found for the selected filters.",
                  tableLeft,
                  y + 20,
                  {
                      width: pageWidth,
                      align: "center",
                  }
              );
      }

      visits.forEach((record, index) => {
          const visit = record.toJSON
              ? record.toJSON()
              : record;

          const visitor = visit.visitor || {};

          const inside = !(
              visit.out_date_time ||
              visit.out_date ||
              visit.out_time
          );

          // Resolve visitor photo from uploads/.
          const visitorPhotoPath = resolveUploadPath(visitor.photo, "visitors");

          const row = {
              index: String(index + 1),
              photo: "",
              visitor: cleanText(
                  visit.fullname ||
                  visit.visitor_name ||
                  visitor.fullname
              ),
              company: cleanText(
                  visit.company_name ||
                  visitor.company_name
              ),
              mobile: cleanText(
                  visit.mobile_no ||
                  visitor.mobile_no
              ),
              toMeet: cleanText(getStaffName(visit.toMeetStaff)),
              purpose: cleanText(visit.meeting_purpose),
              vehicle: cleanText(visit.vehicle_number),
              checkIn: formatDateTime(visit.in_date_time),
              checkOut: formatDateTime(visit.out_date_time),
              gate: cleanText(visit.gate_no),
              status: inside ? "Inside" : "Checked Out",
              remarks: cleanText(visit.remarks),
          };

          const rowHeight = 38;

          if (y + rowHeight > tableBottom - 5) {
              drawNewPage();
          }

          if (index % 2 === 0) {
              doc
                  .rect(tableLeft, y, pageWidth, rowHeight)
                  .fill("#F1F5F9");
          }

          let x = tableLeft;

          columns.forEach((column) => {
              if (column.key === "photo") {
                  // Display photo when available; otherwise show a dash.
                  if (visitorPhotoPath) {
                      try {
                          doc.image(
                              visitorPhotoPath,
                              x + 5,
                              y + 3,
                              {
                                  fit: [
                                      column.width - 10,
                                      rowHeight - 6,
                                  ],
                                  align: "center",
                                  valign: "center",
                              }
                          );
                      } catch (error) {
                          doc
                              .font("Helvetica")
                              .fontSize(7)
                              .fillColor("#666666")
                              .text("-", x + 3, y + 12, {
                                  width: column.width - 6,
                                  align: "center",
                                  lineBreak: false,
                              });
                      }
                  } else {
                      doc
                          .font("Helvetica-Bold")
                          .fontSize(7)
                          .fillColor("#666666")
                          .text("-", x + 3, y + 12, {
                              width: column.width - 6,
                              align: "center",
                              lineBreak: false,
                          });
                  }
              } else {
                  doc
                      .font("Helvetica-Bold")
                      .fontSize(6)
                      .fillColor("#222222")
                      .text(row[column.key], x + 2, y + 5, {
                          width: column.width - 4,
                          height: rowHeight - 8,
                          lineBreak: true,
                          ellipsis: true,
                      });
              }

              x += column.width;
          });

          doc
              .moveTo(tableLeft, y + rowHeight)
              .lineTo(tableLeft + pageWidth, y + rowHeight)
              .strokeColor("#D8DEE6")
              .lineWidth(0.4)
              .stroke();

          y += rowHeight;
      });

      // Footer on every page.
      const range = doc.bufferedPageRange();

      for (let i = 0; i < range.count; i++) {
          doc.switchToPage(range.start + i);

          const footerLineY = doc.page.height - 32;
          const footerTextY = doc.page.height - 24;

          // Footer separator line.
          doc
              .save()
              .moveTo(tableLeft, footerLineY)
              .lineTo(tableLeft + pageWidth, footerLineY)
              .strokeColor("#AAB7C4")
              .lineWidth(0.5)
              .stroke()
              .restore();

          // Generated date and time — left side.
          doc
              .save()
              .font("Helvetica-Bold")
              .fontSize(8)
              .fillColor("#555555")
              .text(
                  `Generated: ${footerDate}`,
                  tableLeft,
                  footerTextY,
                  {
                      width: pageWidth / 2 - 10,
                      height: 10,
                      lineBreak: false,
                      ellipsis: true,
                  }
              )
              .restore();

          // Page number — right side.
          doc
              .save()
              .font("Helvetica-Bold")
              .fontSize(8)
              .fillColor("#555555")
              .text(
                  `Page ${i + 1} of ${range.count}`,
                  tableLeft + pageWidth / 2,
                  footerTextY,
                  {
                      width: pageWidth / 2,
                      height: 10,
                      align: "right",
                      lineBreak: false,
                  }
              )
              .restore();
      }

      doc.end();
    } catch (error) {
      console.error('downloadVisitorVisitsReportPDF error:', error);

      if (!res.headersSent) {
        return res.status(500).json({
          status: false,
          message: 'Unable to generate visitor visits PDF report.',
          error: process.env.NODE_ENV === 'development' ? error.message : undefined,
        });
      }

      res.end();
    }
  },
};

module.exports = visitorVisitController;
