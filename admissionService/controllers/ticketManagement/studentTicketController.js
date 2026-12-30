const fs = require('fs');
const { Op, UniqueConstraintError } = require('sequelize');
const {
  ticket: Ticket,
  ticket_message: TicketMessage,
  ticket_category: TicketCategory,
  ticket_category_user: TicketCategoryUser,
  StaffRegistration,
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
const STUDENT_FILE_BASE = '/api/student/ticket';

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

function divisionConditions(divisionId) {
  const conditions = [{ division_id: null }];
  if (divisionId) conditions.push({ division_id: divisionId });
  return conditions;
}

// Resolves an attachment on a ticket that belongs to the logged-in student.
async function findAttachment(req, res) {
  const { id, fileNo } = req.params;

  const message = await TicketMessage.findOne({
    where: { id },
    include: [
      {
        model: Ticket,
        as: 'ticket',
        where: { regi_id: req.ticketStudent.id },
        attributes: ['id'],
      },
    ],
  });

  if (!message) {
    fail(res, 404, 'Message not found.');
    return null;
  }

  const fileName = ['1', '2', '3'].includes(String(fileNo)) ? message[`file${fileNo}`] : null;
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

const studentTicketController = {
  createTicket: async (req, res) => {
    const files = req.files || [];

    try {
      const { category_id, subject, message } = req.body || {};
      const student = req.ticketStudent;
      const academic_year = getAcademicYear();

      if (!category_id || !subject || !message) {
        removeUploadedFiles(files);
        return fail(res, 400, 'Please fill all required fields.');
      }

      const save = () =>
        sequelize.transaction(async (transaction) => {
          const ticket_no = await generateTicketNo(academic_year, transaction);

          const assignments = await TicketCategoryUser.findAll({
            where: {
              category_id,
              class_id: student.class_id,
              [Op.or]: divisionConditions(student.division_id),
            },
            attributes: ['user_id'],
            raw: true,
            transaction,
          });

          const assigned_to = assignments.length
            ? [...new Set(assignments.map((item) => item.user_id))].join(',')
            : '';

          const ticket = await Ticket.create(
            {
              ticket_no,
              academic_year,
              regi_id: student.id,
              created_by: student.id,
              created_by_type: 'student',
              assigned_to,
              class_id: student.class_id,
              division_id: student.division_id,
              category_id,
              subject,
              status: 'Open',
              last_reply_by: student.id,
              last_reply_type: 'student',
              last_reply_date: new Date(),
            },
            { transaction }
          );

          await TicketMessage.create(
            {
              ticket_id: ticket.id,
              sender_type: 'Student',
              sender_id: student.id,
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

  getTickets: async (req, res) => {
    try {
      const { draw, start, length } = getDataTableParams(req.query);
      const search = req.query.search || '';
      const sortField = req.query.sortField || 'created_at';
      const sortDirection = req.query.sortDirection || 'DESC';
      const status = req.query.status || '';
      const from_date = req.query.from_date || '';
      const to_date = req.query.to_date || '';

      const where = { regi_id: req.ticketStudent.id };

      if (search) {
        where[Op.or] = [
          { ticket_no: { [Op.like]: `%${search}%` } },
          { subject: { [Op.like]: `%${search}%` } },
        ];
      }

      if (status !== '') where.status = status;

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

      const ticket = await Ticket.findOne({
        where: { id: req.params.id, regi_id: req.ticketStudent.id },
        transaction,
      });

      if (!ticket) {
        await rollbackQuietly(transaction);
        return fail(res, 404, 'Ticket not found.');
      }

      if (ticket.status === 'Closed') {
        await rollbackQuietly(transaction);
        return fail(res, 400, 'Ticket is already closed.');
      }

      await ticket.update(
        { status: 'Closed', closed_by: req.ticketStudent.id, closed_at: new Date() },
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
        where: { id, regi_id: req.ticketStudent.id },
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

      const isStudent = (msg) => String(msg.sender_type || '').toLowerCase() === 'student';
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
          attachments: buildAttachments(msg, STUDENT_FILE_BASE),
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
      const studentId = req.ticketStudent.id;

      if (!ticket_id || !message) {
        removeUploadedFiles(files);
        return fail(res, 422, 'Ticket and message are required.');
      }

      transaction = await sequelize.transaction();

      const ticket = await Ticket.findOne({
        where: { id: ticket_id, regi_id: studentId },
        transaction,
      });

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
          sender_id: studentId,
          sender_type: 'Student',
          message,
          ...buildFileColumns(files),
        },
        { transaction }
      );

      await ticket.update(
        {
          last_reply_by: studentId,
          last_reply_type: 'student',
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

  ticketCategoryDropdown: async (req, res) => {
    try {
      const student = req.ticketStudent;

      const assignments = await TicketCategoryUser.findAll({
        where: {
          class_id: student.class_id,
          [Op.or]: divisionConditions(student.division_id),
        },
        attributes: ['category_id'],
        raw: true,
      });

      const categoryIds = [...new Set(assignments.map((row) => row.category_id))];
      if (!categoryIds.length) {
        return res.json({ success: true, data: [] });
      }

      const categories = await TicketCategory.findAll({
        where: { id: { [Op.in]: categoryIds }, is_active: 1 },
        attributes: ['id', 'name'],
        order: [['name', 'ASC']],
      });

      return res.json({ success: true, data: categories });
    } catch (err) {
      return fail(res, 500, err.message);
    }
  },
};

module.exports = studentTicketController;
