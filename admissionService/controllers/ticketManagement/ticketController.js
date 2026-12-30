const fs = require('fs');
const { Op, UniqueConstraintError } = require('sequelize');
const {
  ticket: Ticket,
  ticket_message: TicketMessage,
  ticket_category_user: TicketCategoryUser,
  StaffRegistration,
  division_master,
  par_student_personal_information: Student,
  sequelize,
} = require('../../models');
const {
  STAFF_NAME_ATTRIBUTES,
  STAFF_CONTACT_ATTRIBUTES,
  STUDENT_SENDER_ATTRIBUTES,
  STUDENT_FULL_ATTRIBUTES,
  staffInclude,
  classInclude,
  divisionInclude,
  studentInclude,
  categoryInclude,
  getDataTableParams,
  getAcademicYear,
  generateTicketNo,
  assignedToCondition,
  buildVisibilityWhere,
  parseAssignedIds,
  joinName,
  buildFileColumns,
  removeUploadedFiles,
  getAttachmentPath,
  buildAttachments,
  rollbackQuietly,
} = require('../../utils/ticketManagementHelper');

const EMPTY_COUNTS = { total: 0, open: 0, closed: 0 };
const TICKET_NO_ATTEMPTS = 3;

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

async function countTickets(where) {
  const [total, open, closed] = await Promise.all([
    Ticket.count({ where }),
    Ticket.count({ where: { ...where, status: 'Open' } }),
    Ticket.count({ where: { ...where, status: 'Closed' } }),
  ]);
  return { total, open, closed };
}

async function findStaffMap(ids, attributes) {
  if (!ids.length) return {};

  const users = await StaffRegistration.findAll({
    where: { id: [...new Set(ids)] },
    attributes,
    raw: true,
  });

  return Object.fromEntries(users.map((user) => [user.id, user]));
}

// Resolves an attachment or sends the matching 404 response.
async function findAttachment(req, res) {
  const { id, fileNo } = req.params;

  const message = await TicketMessage.findByPk(id);
  if (!message) {
    fail(res, 404, 'Message not found.');
    return null;
  }

  const fileName = ['1', '2', '3'].includes(fileNo) ? message[`file${fileNo}`] : null;
  if (!fileName) {
    fail(res, 404, 'Attachment not found.');
    return null;
  }

  const filePath = getAttachmentPath(fileName);
  if (!fs.existsSync(filePath)) {
    fail(res, 404, 'File does not exist.');
    return null;
  }

  return {
    filePath,
    originalName: message[`file${fileNo}_original_name`] || fileName,
    mimeType: message[`file${fileNo}_type`],
  };
}

const ticketController = {
  getTicketDashboardCount: async (req, res) => {
    try {
      const data = await countTickets(buildVisibilityWhere(req.ticketStaff));
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message, data: EMPTY_COUNTS });
    }
  },

  createTicket: async (req, res) => {
    const files = req.files || [];

    try {
      const { regi_id, class_id, category_id, subject, message } = req.body || {};
      const division_id = (req.body || {}).division_id || null;
      const staff_id = req.ticketStaff.id;
      const academic_year = getAcademicYear();

      if (!regi_id || !class_id || !category_id || !subject || !message) {
        removeUploadedFiles(files);
        return fail(res, 400, 'Please fill all required fields.');
      }

      const divisionConditions = [{ division_id: null }];
      if (division_id) divisionConditions.push({ division_id });

      const save = () =>
        sequelize.transaction(async (transaction) => {
          const ticket_no = await generateTicketNo(academic_year, transaction);

          const assignments = await TicketCategoryUser.findAll({
            where: { category_id, class_id, [Op.or]: divisionConditions },
            attributes: ['user_id'],
            raw: true,
            transaction,
          });

          const assigned_to = assignments.length
            ? [...new Set(assignments.map((item) => item.user_id))].join(',')
            : String(staff_id);

          const ticket = await Ticket.create(
            {
              ticket_no,
              academic_year,
              regi_id,
              staff_id,
              created_by: staff_id,
              created_by_type: 'staff',
              assigned_to,
              class_id,
              division_id,
              category_id,
              subject,
              status: 'Open',
              last_reply_by: staff_id,
              last_reply_type: 'staff',
              last_reply_date: new Date(),
            },
            { transaction }
          );

          await TicketMessage.create(
            {
              ticket_id: ticket.id,
              sender_type: 'Staff',
              sender_id: staff_id,
              message,
              ...buildFileColumns(files, true),
            },
            { transaction }
          );

          return ticket;
        });

      let ticket;
      for (let attempt = 1; !ticket; attempt += 1) {
        try {
          ticket = await save();
        } catch (error) {
          // Another request took the same ticket number concurrently.
          if (!(error instanceof UniqueConstraintError) || attempt >= TICKET_NO_ATTEMPTS) throw error;
        }
      }

      return res.status(200).json({
        success: true,
        message: 'Ticket created successfully.',
        ticket_id: ticket.id,
        ticket_no: ticket.ticket_no,
      });
    } catch (error) {
      removeUploadedFiles(files);
      return fail(res, 500, error.message);
    }
  },

  getCategoryClassDivision: async (req, res) => {
    try {
      const rows = await TicketCategoryUser.findAll({
        where: { category_id: req.params.category_id },
        include: [classInclude(), divisionInclude()],
        order: [
          ['class_id', 'ASC'],
          ['division_id', 'ASC'],
        ],
      });

      const grouped = [];
      const allDivisionClasses = new Set();
      let allDivisions = null;

      for (const row of rows) {
        // Assignments without a class are allowed but cannot be listed here.
        if (!row.class) continue;

        let cls = grouped.find((x) => String(x.class_id) === String(row.class_id));
        if (!cls) {
          cls = {
            class_id: row.class.id,
            class_name: row.class.get('class'),
            divisions: [],
          };
          grouped.push(cls);
        }

        if (allDivisionClasses.has(cls.class_id)) continue;

        // NULL means all divisions.
        if (row.division_id == null) {
          if (!allDivisions) {
            const divisions = await division_master.findAll({
              attributes: ['id', 'division_name'],
              order: [['division_name', 'ASC']],
              raw: true,
            });
            allDivisions = divisions.map((d) => ({ division_id: d.id, division_name: d.division_name }));
          }
          cls.divisions = allDivisions;
          allDivisionClasses.add(cls.class_id);
        } else if (row.division && !cls.divisions.some((d) => d.division_id === row.division.id)) {
          cls.divisions.push({
            division_id: row.division.id,
            division_name: row.division.get('division'),
          });
        }
      }

      return res.json({ success: true, data: grouped });
    } catch (error) {
      return fail(res, 500, error.message);
    }
  },

  getTickets: async (req, res) => {
    try {
      const { draw, start, length } = getDataTableParams(req.query);
      const search = req.query.search || '';
      const sortField = req.query.sortField || 'created_at';
      const sortDirection = req.query.sortDirection || 'DESC';
      const status = req.query.status || '';
      const category_id = req.query.category_id || '';
      const class_id = req.query.class_id || '';
      const assigned_to = req.query.assigned_to || '';
      const from_date = req.query.from_date || '';
      const to_date = req.query.to_date || '';

      const where = buildVisibilityWhere(req.ticketStaff);

      if (search) {
        where[Op.or] = [
          { ticket_no: { [Op.like]: `%${search}%` } },
          { subject: { [Op.like]: `%${search}%` } },
        ];
      }

      if (status !== '') where.status = status;
      if (category_id !== '') where.category_id = category_id;
      if (class_id !== '') where.class_id = class_id;
      if (assigned_to) where.assigned_to = assignedToCondition(assigned_to);

      if (from_date && to_date) {
        where.created_at = { [Op.between]: [`${from_date} 00:00:00`, `${to_date} 23:59:59`] };
      } else if (from_date) {
        where.created_at = { [Op.gte]: `${from_date} 00:00:00` };
      } else if (to_date) {
        where.created_at = { [Op.lte]: `${to_date} 23:59:59` };
      }

      const { count, rows } = await Ticket.findAndCountAll({
        where,
        include: [categoryInclude(), classInclude(), divisionInclude(), studentInclude()],
        offset: start,
        limit: length,
        order: [[sortField, sortDirection]],
      });

      const userMap = await findStaffMap(
        rows.flatMap((ticket) => parseAssignedIds(ticket.assigned_to)),
        STAFF_NAME_ATTRIBUTES
      );

      rows.forEach((ticket) => {
        ticket.dataValues.assignedUsers = parseAssignedIds(ticket.assigned_to)
          .map((id) => userMap[id])
          .filter(Boolean);
      });

      const summary = await countTickets(where);

      return res.json({
        draw,
        recordsTotal: count,
        recordsFiltered: count,
        data: rows,
        summary,
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message, summary: EMPTY_COUNTS });
    }
  },

  closeTicket: async (req, res) => {
    let transaction;
    try {
      transaction = await sequelize.transaction();

      const ticket = await Ticket.findByPk(req.params.id, { transaction });
      if (!ticket) {
        await rollbackQuietly(transaction);
        return fail(res, 404, 'Ticket not found.');
      }

      if (ticket.status === 'Closed') {
        await rollbackQuietly(transaction);
        return fail(res, 400, 'Ticket is already closed.');
      }

      await ticket.update(
        { status: 'Closed', closed_by: req.ticketStaff.id, closed_at: new Date() },
        { transaction }
      );

      await transaction.commit();
      return res.json({ success: true, message: 'Ticket closed successfully.' });
    } catch (err) {
      await rollbackQuietly(transaction);
      return fail(res, 500, err.message);
    }
  },

  getTicketDetails: async (req, res) => {
    try {
      const { id } = req.params;

      const ticket = await Ticket.findOne({
        where: { id },
        include: [
          studentInclude(STUDENT_FULL_ATTRIBUTES),
          classInclude(),
          divisionInclude(),
          categoryInclude(null),
          staffInclude('createdUser'),
        ],
      });

      if (!ticket) return fail(res, 404, 'Ticket not found.');

      // created_by holds a student id on student-created tickets.
      if (ticket.created_by_type !== 'staff') {
        ticket.dataValues.createdUser = null;
      }

      const assignedIds = parseAssignedIds(ticket.assigned_to);
      ticket.dataValues.assignedUsers = assignedIds.length
        ? await StaffRegistration.findAll({
            where: { id: assignedIds },
            attributes: STAFF_CONTACT_ATTRIBUTES,
          })
        : [];

      const messages = await TicketMessage.findAll({
        where: { ticket_id: id },
        order: [
          ['created_at', 'ASC'],
          ['id', 'ASC'],
        ],
      });

      const isStudent = (msg) => msg.sender_type.toLowerCase() === 'student';
      const studentIds = [...new Set(messages.filter(isStudent).map((msg) => msg.sender_id))];

      const staffMap = await findStaffMap(
        messages.filter((msg) => !isStudent(msg)).map((msg) => msg.sender_id),
        STAFF_CONTACT_ATTRIBUTES
      );
      const students = studentIds.length
        ? await Student.findAll({
            where: { id: studentIds },
            attributes: STUDENT_SENDER_ATTRIBUTES,
            raw: true,
          })
        : [];
      const studentMap = Object.fromEntries(students.map((student) => [student.id, student]));

      const formattedMessages = messages.map((msg) => {
        let sender;
        let sender_name = msg.sender_type;

        if (isStudent(msg)) {
          sender = studentMap[msg.sender_id] || null;
          if (sender) sender_name = joinName(sender.student_first_name, sender.student_last_name);
        } else {
          sender = staffMap[msg.sender_id] || null;
          if (sender) sender_name = joinName(sender.first_name, sender.last_name);
        }

        return {
          ...msg.toJSON(),
          sender,
          sender_name,
          attachments: buildAttachments(msg),
        };
      });

      return res.json({ success: true, ticket, messages: formattedMessages });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch ticket details.',
        error: error.message,
      });
    }
  },

  replyTicket: async (req, res) => {
    const files = req.files || [];
    let transaction;

    try {
      const { ticket_id, message } = req.body || {};
      const staffId = req.ticketStaff.id;

      if (!ticket_id || !message) {
        removeUploadedFiles(files);
        return fail(res, 422, 'Ticket and message are required.');
      }

      transaction = await sequelize.transaction();

      const ticket = await Ticket.findByPk(ticket_id, { transaction });
      if (!ticket) {
        await rollbackQuietly(transaction);
        removeUploadedFiles(files);
        return fail(res, 404, 'Ticket not found.');
      }

      if (ticket.status === 'Closed') {
        await ticket.update(
          {
            status: 'Open',
            closed_by: null,
            closed_at: null,
            reopened_count: (ticket.reopened_count || 0) + 1,
          },
          { transaction }
        );
      }

      const reply = await TicketMessage.create(
        {
          ticket_id,
          sender_id: staffId,
          sender_type: 'Staff',
          message,
          ...buildFileColumns(files),
        },
        { transaction }
      );

      await ticket.update(
        {
          last_reply_by: staffId,
          last_reply_type: 'staff',
          last_reply_date: new Date(),
          updated_at: new Date(),
          status: 'Open',
        },
        { transaction }
      );

      await transaction.commit();
      return res.json({ success: true, message: 'Reply sent successfully.', data: reply });
    } catch (error) {
      await rollbackQuietly(transaction);
      removeUploadedFiles(files);
      return res.status(500).json({
        success: false,
        message: 'Failed to send reply.',
        error: error.message,
      });
    }
  },

  viewAttachment: async (req, res) => {
    try {
      if (!['1', '2', '3'].includes(req.params.fileNo)) {
        return fail(res, 400, 'Invalid file number.');
      }

      const file = await findAttachment(req, res);
      if (!file) return undefined;

      if (file.mimeType?.startsWith('image/')) {
        return res.sendFile(file.filePath);
      }

      if (file.mimeType === 'application/pdf') {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'inline');
        return res.sendFile(file.filePath);
      }

      return res.download(file.filePath, file.originalName);
    } catch (error) {
      return fail(res, 500, error.message);
    }
  },

  downloadAttachment: async (req, res) => {
    try {
      const file = await findAttachment(req, res);
      if (!file) return undefined;

      return res.download(file.filePath, file.originalName);
    } catch (error) {
      return fail(res, 500, error.message);
    }
  },
};

module.exports = ticketController;
