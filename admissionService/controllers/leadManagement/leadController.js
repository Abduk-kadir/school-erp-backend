const { Op } = require('sequelize');
const {
  lead: Lead,
  lead_status: LeadStatus,
  lead_source: LeadSource,
  lead_followup: LeadFollowup,
  lead_notification: LeadNotification,
  class_master,
  StaffRegistration,
  sequelize,
} = require('../../models');
const {
  getStaffId,
  STAFF_NAME_ATTRIBUTES,
  CLASS_ATTRIBUTES,
  LEAD_DUPLICATE_ATTRIBUTES,
  counselorInclude,
  classInclude,
  generateLeadNo,
  getPagination,
  buildLeadSearch,
  findLeadIdsByNextFollowup,
} = require('../../utils/leadManagementHelper');

const OPTIONAL_CREATE_FIELDS = [
  'date_of_birth',
  'gender',
  'class_id',
  'previous_school',
  'parent_relation',
  'alternate_mobile',
  'whatsapp',
  'mother_whatsapp',
  'email',
  'address',
  'city',
  'lead_source_id',
  'counselor_id',
  'campus_visit_at',
  'remarks',
];

const OPTIONAL_UPDATE_FIELDS = [
  ...OPTIONAL_CREATE_FIELDS,
  'status_id',
  'first_contact_at',
  'last_contact_at',
  'next_followup_at',
  'application_no',
  'admission_status',
  'admission_date',
  'lost_reason',
];

function handleError(res, label, error, { fallback, withSql = false, fixedStatus = false } = {}) {
  console.error(label, error);
  if (withSql) console.error('SQL:', error.sql);

  const payload = {
    success: false,
    message: fallback ? error.message || fallback : error.message,
  };
  if (withSql) payload.sql = error.sql || null;

  return res.status(fixedStatus ? 500 : error.statusCode || 500).json(payload);
}

async function resolveDefaultStatusId() {
  const newStatus = await LeadStatus.findOne({ where: { code: 'NEW', status: 1 } });
  if (newStatus) return newStatus.id;

  const firstStatus = await LeadStatus.findOne({
    where: { status: 1 },
    order: [
      ['display_order', 'ASC'],
      ['id', 'ASC'],
    ],
  });

  return firstStatus?.id || 1;
}

const leadController = {
  createLead: async (req, res) => {
    try {
      const body = req.body || {};
      const { student_name, parent_name, mobile, mother_mobile, status_id, priority, enquiry_date } = body;

      if (!student_name || !String(student_name).trim()) {
        return res.status(400).json({ success: false, message: 'Student name is required' });
      }

      if (!parent_name || !String(parent_name).trim()) {
        return res.status(400).json({ success: false, message: 'Parent name is required' });
      }

      if (!mobile || !String(mobile).trim()) {
        return res.status(400).json({ success: false, message: 'Mobile number is required' });
      }

      const cleanMobile = String(mobile).trim();

      const existingLead = await Lead.findOne({
        where: { mobile: cleanMobile },
        attributes: LEAD_DUPLICATE_ATTRIBUTES,
      });

      if (existingLead) {
        return res.status(409).json({
          success: false,
          duplicate: true,
          message: 'A lead already exists with this mobile number',
          data: existingLead,
        });
      }

      const userId = await getStaffId(req);
      const finalStatusId = status_id || (await resolveDefaultStatusId());

      const optional = {};
      for (const field of OPTIONAL_CREATE_FIELDS) {
        optional[field] = body[field] || null;
      }

      const lead = await sequelize.transaction(async (transaction) => {
        let leadNo;
        let exists = true;

        while (exists) {
          leadNo = generateLeadNo();
          exists = !!(await Lead.findOne({
            where: { lead_no: leadNo },
            attributes: ['id'],
            transaction,
          }));
        }

        return Lead.create(
          {
            ...optional,
            lead_no: leadNo,
            enquiry_date: enquiry_date || new Date(),
            student_name: String(student_name).trim(),
            parent_name: String(parent_name).trim(),
            mobile: cleanMobile,
            mother_mobile: mother_mobile || '',
            status_id: finalStatusId,
            priority: priority || 'Medium',
            created_by: userId,
            updated_by: userId,
          },
          { transaction }
        );
      });

      return res.status(201).json({
        success: true,
        message: 'Lead created successfully',
        data: lead,
      });
    } catch (error) {
      return handleError(res, 'Create Lead Error:', error, { fallback: 'Unable to create lead' });
    }
  },

  checkDuplicateMobile: async (req, res) => {
    try {
      const mobile = String(req.query.mobile || '').trim();
      const excludeId = Number(req.query.exclude_id || 0);

      if (!mobile) {
        return res.json({ success: true, duplicate: false, data: null });
      }

      const where = { mobile };
      if (excludeId) where.id = { [Op.ne]: excludeId };

      const lead = await Lead.findOne({ where, attributes: LEAD_DUPLICATE_ATTRIBUTES });

      return res.json({
        success: true,
        duplicate: !!lead,
        data: lead || null,
      });
    } catch (error) {
      return handleError(res, 'Check Duplicate Mobile Error:', error);
    }
  },

  getLeads: async (req, res) => {
    try {
      const {
        search = '',
        status_id,
        lead_source_id,
        class_id,
        counselor_id,
        priority,
        next_followup_from,
        next_followup_to,
        page = 1,
        limit = 100,
      } = req.query;

      const { pageNumber, limitNumber, offset } = getPagination(page, limit, 100, 500);
      const where = {};
      const searchText = String(search).trim();

      if (searchText) {
        where[Op.or] = buildLeadSearch(searchText, [
          'lead_no',
          'student_name',
          'parent_name',
          'mobile',
          'alternate_mobile',
        ]);
      }

      if (status_id) where.status_id = status_id;
      if (lead_source_id) where.lead_source_id = lead_source_id;
      if (class_id) where.class_id = class_id;
      if (counselor_id) where.counselor_id = counselor_id;
      if (priority) where.priority = priority;

      if (next_followup_from || next_followup_to) {
        where.id = { [Op.in]: await findLeadIdsByNextFollowup(next_followup_from, next_followup_to) };
      }

      const result = await Lead.findAndCountAll({
        where,
        include: [
          { model: LeadStatus, as: 'status', required: false },
          { model: LeadSource, as: 'source', required: false },
          classInclude(),
          counselorInclude(),
        ],
        order: [['id', 'DESC']],
        limit: limitNumber,
        offset,
        distinct: true,
      });

      const leads = result.rows.map((lead) => lead.toJSON());

      if (leads.length > 0) {
        const followups = await LeadFollowup.findAll({
          where: { lead_id: { [Op.in]: leads.map((lead) => lead.id) } },
          include: [counselorInclude()],
          order: [
            ['followup_at', 'DESC'],
            ['id', 'DESC'],
          ],
        });

        const latestFollowupMap = new Map();
        for (const followup of followups) {
          if (!latestFollowupMap.has(followup.lead_id)) {
            latestFollowupMap.set(followup.lead_id, followup.toJSON());
          }
        }

        for (const lead of leads) {
          lead.latest_followup = latestFollowupMap.get(lead.id) || null;
        }
      }

      return res.json({
        success: true,
        data: leads,
        total: result.count,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(result.count / limitNumber),
      });
    } catch (error) {
      return handleError(res, 'getLeads error:', error, {
        fallback: 'Failed to fetch leads',
        fixedStatus: true,
      });
    }
  },

  getLead: async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!id) {
        return res.status(400).json({ success: false, message: 'Invalid lead ID' });
      }

      const lead = await Lead.findByPk(id, {
        include: [
          classInclude(),
          { model: LeadStatus, as: 'status', attributes: ['id', 'name', 'code'], required: false },
          { model: LeadSource, as: 'source', attributes: ['id', 'name', 'code'], required: false },
          counselorInclude(STAFF_NAME_ATTRIBUTES),
          {
            model: LeadFollowup,
            as: 'followups',
            separate: true,
            order: [['followup_at', 'DESC']],
          },
        ],
      });

      if (!lead) {
        return res.status(404).json({ success: false, message: 'Lead not found' });
      }

      return res.json({ success: true, data: lead });
    } catch (error) {
      return handleError(res, 'Get Lead Error:', error, { withSql: true });
    }
  },

  updateLead: async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!id) {
        return res.status(400).json({ success: false, message: 'Invalid lead ID' });
      }

      const lead = await Lead.findByPk(id);

      if (!lead) {
        return res.status(404).json({ success: false, message: 'Lead not found' });
      }

      const body = req.body || {};
      const { student_name, parent_name, mobile, mother_mobile, priority, enquiry_date } = body;

      const cleanMobile = mobile !== undefined ? String(mobile).trim() : lead.mobile;

      if (mobile !== undefined && cleanMobile !== lead.mobile) {
        const duplicate = await Lead.findOne({
          where: { mobile: cleanMobile, id: { [Op.ne]: id } },
        });

        if (duplicate) {
          return res.status(409).json({
            success: false,
            duplicate: true,
            message: 'Another lead already exists with this mobile number',
            data: duplicate,
          });
        }
      }

      if (student_name !== undefined && !String(student_name).trim()) {
        return res.status(400).json({ success: false, message: 'Student name is required' });
      }

      if (parent_name !== undefined && !String(parent_name).trim()) {
        return res.status(400).json({ success: false, message: 'Parent name is required' });
      }

      const updates = {
        student_name: student_name !== undefined ? String(student_name).trim() : lead.student_name,
        parent_name: parent_name !== undefined ? String(parent_name).trim() : lead.parent_name,
        mobile: cleanMobile,
        mother_mobile: mother_mobile !== undefined ? mother_mobile || '' : lead.mother_mobile,
        priority: priority !== undefined ? priority : lead.priority,
        enquiry_date: enquiry_date !== undefined ? enquiry_date : lead.enquiry_date,
        updated_by: await getStaffId(req),
      };

      for (const field of OPTIONAL_UPDATE_FIELDS) {
        updates[field] = body[field] !== undefined ? body[field] || null : lead[field];
      }

      await lead.update(updates);

      return res.json({
        success: true,
        message: 'Lead updated successfully',
        data: lead,
      });
    } catch (error) {
      return handleError(res, 'Update Lead Error:', error, { withSql: true });
    }
  },

  deleteLead: async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!id) {
        return res.status(400).json({ success: false, message: 'Invalid lead ID' });
      }

      const lead = await Lead.findByPk(id);

      if (!lead) {
        return res.status(404).json({ success: false, message: 'Lead not found' });
      }

      await sequelize.transaction(async (transaction) => {
        await LeadNotification.destroy({ where: { lead_id: id }, transaction });
        await LeadFollowup.destroy({ where: { lead_id: id }, transaction });
        await lead.destroy({ transaction });
      });

      return res.json({ success: true, message: 'Lead deleted successfully' });
    } catch (error) {
      return handleError(res, 'Delete Lead Error:', error);
    }
  },

  getLeadCounselors: async (req, res) => {
    try {
      const counselors = await StaffRegistration.findAll({
        attributes: STAFF_NAME_ATTRIBUTES,
        order: [['firstname', 'ASC']],
      });

      return res.json({ success: true, data: counselors });
    } catch (error) {
      return handleError(res, 'Get Lead Counselors Error:', error, {
        fallback: 'Failed to fetch counselors',
        fixedStatus: true,
      });
    }
  },

  getLeadStatuses: async (req, res) => {
    try {
      const statuses = await LeadStatus.findAll({ order: [['id', 'ASC']] });
      return res.json({ success: true, data: statuses });
    } catch (error) {
      return handleError(res, 'Get Lead Statuses Error:', error, {
        fallback: 'Failed to fetch lead statuses',
        fixedStatus: true,
      });
    }
  },

  getLeadSources: async (req, res) => {
    try {
      const sources = await LeadSource.findAll({ order: [['id', 'ASC']] });
      return res.json({ success: true, data: sources });
    } catch (error) {
      return handleError(res, 'Get Lead Sources Error:', error, {
        fallback: 'Failed to fetch lead sources',
        fixedStatus: true,
      });
    }
  },

  createLeadSource: async (req, res) => {
    try {
      const body = req.body || {};
      const name = String(body.name ?? '').trim();
      const code = String(body.code ?? '').trim().toUpperCase();
      const displayOrder = body.display_order === undefined || body.display_order === ''
        ? 0
        : Number(body.display_order);
      const status = body.status === undefined || body.status === '' ? 1 : Number(body.status);

      if (!name) {
        return res.status(400).json({ success: false, message: 'Source name is required' });
      }

      if (name.length > 100) {
        return res.status(400).json({ success: false, message: 'Source name cannot exceed 100 characters' });
      }

      if (!code) {
        return res.status(400).json({ success: false, message: 'Source code is required' });
      }

      if (code.length > 50) {
        return res.status(400).json({ success: false, message: 'Source code cannot exceed 50 characters' });
      }

      if (!Number.isInteger(displayOrder) || displayOrder < 0) {
        return res.status(400).json({ success: false, message: 'Display order must be a non-negative integer' });
      }

      if (![0, 1].includes(status)) {
        return res.status(400).json({ success: false, message: 'Status must be 0 or 1' });
      }

      const existing = await LeadSource.findOne({ where: { code } });
      if (existing) {
        return res.status(409).json({ success: false, message: 'Lead source code already exists' });
      }

      const source = await LeadSource.create({
        name,
        code,
        display_order: displayOrder,
        status,
      });

      return res.status(201).json({
        success: true,
        message: 'Lead source created successfully',
        data: source,
      });
    } catch (error) {
      return handleError(res, 'Create Lead Source Error:', error, {
        fallback: 'Unable to create lead source',
      });
    }
  },

  deleteLeadSource: async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid lead source ID' });
      }

      const source = await LeadSource.findByPk(id);

      if (!source) {
        return res.status(404).json({ success: false, message: 'Lead source not found' });
      }

      const usedBy = await Lead.count({ where: { lead_source_id: id } });
      if (usedBy) {
        return res.status(409).json({
          success: false,
          message: `Lead source is used by ${usedBy} lead(s) and cannot be deleted`,
        });
      }

      await source.destroy();

      return res.json({ success: true, message: 'Lead source deleted successfully' });
    } catch (error) {
      return handleError(res, 'Delete Lead Source Error:', error, {
        fallback: 'Unable to delete lead source',
      });
    }
  },

  getLeadClasses: async (req, res) => {
    try {
      const classes = await class_master.findAll({
        attributes: CLASS_ATTRIBUTES,
        order: [['id', 'ASC']],
      });

      return res.json({ success: true, data: classes });
    } catch (error) {
      return handleError(res, 'Get Lead Classes Error:', error, {
        fallback: 'Failed to fetch classes',
        fixedStatus: true,
      });
    }
  },
};

module.exports = leadController;
