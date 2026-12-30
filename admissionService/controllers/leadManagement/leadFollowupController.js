const { Op } = require('sequelize');
const { lead: Lead, lead_followup: LeadFollowup } = require('../../models');
const {
  getStaffId,
  LEAD_SUMMARY_ATTRIBUTES,
  FOLLOWUP_TYPES,
  FOLLOWUP_STATUSES,
  counselorInclude,
  formatDateTime,
  getPagination,
  buildLeadSearch,
} = require('../../utils/leadManagementHelper');

function handleError(res, label, error, message) {
  console.error(label, error);

  return res.status(500).json({
    success: false,
    message,
    error: error.message,
  });
}

function findFollowUpWithLead(id) {
  return LeadFollowup.findByPk(id, {
    include: [{ model: Lead, as: 'lead', attributes: LEAD_SUMMARY_ATTRIBUTES }],
  });
}

function readFollowupAt(body) {
  if (body.followup_at) return body.followup_at;
  if (body.follow_up_date) return `${body.follow_up_date} ${body.follow_up_time || '00:00:00'}`;
  return null;
}

function readNextFollowupAt(body) {
  if (body.next_followup_at) return body.next_followup_at;
  if (body.next_follow_up_date) return `${body.next_follow_up_date} 00:00:00`;
  return null;
}

function isCleared(value) {
  return value === null || value === '';
}

const leadFollowupController = {
  getFollowUps: async (req, res) => {
    try {
      const {
        search = '',
        status = '',
        type = '',
        counselor_id = '',
        from_date = '',
        to_date = '',
        page = 1,
        limit = 50,
      } = req.query;

      const { pageNumber, limitNumber, offset } = getPagination(page, limit, 50, 200);
      const where = {};

      if (status) where.status = status;
      if (type) where.type = type;
      if (counselor_id) where.counselor_id = counselor_id;

      if (from_date && to_date) {
        where.followup_at = { [Op.between]: [`${from_date} 00:00:00`, `${to_date} 23:59:59`] };
      } else if (from_date) {
        where.followup_at = { [Op.gte]: `${from_date} 00:00:00` };
      } else if (to_date) {
        where.followup_at = { [Op.lte]: `${to_date} 23:59:59` };
      }

      const searchText = String(search).trim();
      const leadWhere = searchText ? { [Op.or]: buildLeadSearch(searchText) } : {};

      const result = await LeadFollowup.findAndCountAll({
        where,
        include: [
          {
            model: Lead,
            as: 'lead',
            required: !!searchText,
            where: leadWhere,
            attributes: LEAD_SUMMARY_ATTRIBUTES,
          },
          counselorInclude(),
        ],
        order: [['followup_at', 'DESC']],
        limit: limitNumber,
        offset,
        distinct: true,
      });

      return res.json({
        success: true,
        data: result.rows,
        pagination: {
          total: result.count,
          page: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(result.count / limitNumber),
        },
      });
    } catch (error) {
      return handleError(res, 'Get Follow-Ups Error:', error, 'Unable to load follow-ups.');
    }
  },

  getFollowUp: async (req, res) => {
    try {
      const followUp = await findFollowUpWithLead(req.params.id);

      if (!followUp) {
        return res.status(404).json({ success: false, message: 'Follow-up not found.' });
      }

      return res.json({ success: true, data: followUp });
    } catch (error) {
      return handleError(res, 'Get Follow-Up Error:', error, 'Unable to load follow-up.');
    }
  },

  createFollowUp: async (req, res) => {
    try {
      const body = req.body || {};
      const { lead_id, follow_up_type, type, status, remarks, discussion, response, counselor_id } = body;

      if (!lead_id) {
        return res.status(400).json({ success: false, message: 'Lead is required.' });
      }

      const lead = await Lead.findByPk(lead_id);

      if (!lead) {
        return res.status(404).json({ success: false, message: 'Lead not found.' });
      }

      const followupAt = formatDateTime(readFollowupAt(body));

      if (!followupAt) {
        return res.status(400).json({ success: false, message: 'Follow-up date is required.' });
      }

      const userId = await getStaffId(req);

      const followUp = await LeadFollowup.create({
        lead_id,
        followup_at: followupAt,
        type: type || follow_up_type || 'Call',
        counselor_id: counselor_id || null,
        status: status || 'Pending',
        discussion: discussion || remarks || null,
        response: response || null,
        next_followup_at: formatDateTime(readNextFollowupAt(body)),
        completed_at: status === 'Completed' ? new Date() : null,
        created_by: userId || null,
      });

      return res.status(201).json({
        success: true,
        message: 'Follow-up created successfully.',
        data: await findFollowUpWithLead(followUp.id),
      });
    } catch (error) {
      return handleError(res, 'Create Follow-Up Error:', error, 'Unable to create follow-up.');
    }
  },

  updateFollowUp: async (req, res) => {
    try {
      const followUp = await LeadFollowup.findByPk(req.params.id);

      if (!followUp) {
        return res.status(404).json({ success: false, message: 'Follow-up not found.' });
      }

      const body = req.body || {};
      const {
        lead_id,
        follow_up_type,
        type,
        status,
        remarks,
        discussion,
        response,
        next_follow_up_date,
        next_followup_at,
        counselor_id,
      } = body;

      if (lead_id) {
        const lead = await Lead.findByPk(lead_id);

        if (!lead) {
          return res.status(404).json({ success: false, message: 'Lead not found.' });
        }

        followUp.lead_id = lead_id;
      }

      const followupAt = readFollowupAt(body);

      if (followupAt) {
        const parsedFollowup = formatDateTime(followupAt);

        if (!parsedFollowup) {
          return res.status(400).json({ success: false, message: 'Invalid follow-up date.' });
        }

        followUp.followup_at = parsedFollowup;
      }

      if (type || follow_up_type) {
        followUp.type = type || follow_up_type;
      }

      if (status) {
        followUp.status = status;
        followUp.completed_at = status === 'Completed' ? followUp.completed_at || new Date() : null;
      }

      if (discussion !== undefined || remarks !== undefined) {
        followUp.discussion = discussion !== undefined ? discussion : remarks;
      }

      if (response !== undefined) {
        followUp.response = response;
      }

      if (counselor_id !== undefined) {
        followUp.counselor_id = counselor_id || null;
      }

      const nextFollowup = readNextFollowupAt(body);

      if (nextFollowup) {
        followUp.next_followup_at = formatDateTime(nextFollowup);
      } else if (isCleared(next_followup_at) || isCleared(next_follow_up_date)) {
        followUp.next_followup_at = null;
      }

      await followUp.save();

      return res.json({
        success: true,
        message: 'Follow-up updated successfully.',
        data: await findFollowUpWithLead(followUp.id),
      });
    } catch (error) {
      return handleError(res, 'Update Follow-Up Error:', error, 'Unable to update follow-up.');
    }
  },

  deleteFollowUp: async (req, res) => {
    try {
      const followUp = await LeadFollowup.findByPk(req.params.id);

      if (!followUp) {
        return res.status(404).json({ success: false, message: 'Follow-up not found.' });
      }

      await followUp.destroy();

      return res.json({ success: true, message: 'Follow-up deleted successfully.' });
    } catch (error) {
      return handleError(res, 'Delete Follow-Up Error:', error, 'Unable to delete follow-up.');
    }
  },

  completeFollowUp: async (req, res) => {
    try {
      const followUp = await LeadFollowup.findByPk(req.params.id);

      if (!followUp) {
        return res.status(404).json({ success: false, message: 'Follow-up not found.' });
      }

      const body = req.body || {};

      followUp.status = 'Completed';
      followUp.completed_at = new Date();

      if (body.response !== undefined) followUp.response = body.response;
      if (body.discussion !== undefined) followUp.discussion = body.discussion;
      if (body.next_followup_at !== undefined) {
        followUp.next_followup_at = body.next_followup_at ? formatDateTime(body.next_followup_at) : null;
      }

      await followUp.save();

      return res.json({
        success: true,
        message: 'Follow-up completed successfully.',
        data: followUp,
      });
    } catch (error) {
      return handleError(res, 'Complete Follow-Up Error:', error, 'Unable to complete follow-up.');
    }
  },

  getFollowUpTypes: async (req, res) => {
    return res.json({ success: true, data: FOLLOWUP_TYPES });
  },

  getFollowUpStatuses: async (req, res) => {
    return res.json({ success: true, data: FOLLOWUP_STATUSES });
  },

  getFollowUpLeads: async (req, res) => {
    try {
      const { search = '', page = 1, limit = 50 } = req.query;
      const { pageNumber, limitNumber, offset } = getPagination(page, limit, 50, 100);

      const where = {};
      const searchText = String(search).trim();

      if (searchText) {
        where[Op.or] = buildLeadSearch(searchText);
      }

      const result = await Lead.findAndCountAll({
        where,
        attributes: LEAD_SUMMARY_ATTRIBUTES,
        order: [['id', 'DESC']],
        limit: limitNumber,
        offset,
      });

      return res.json({
        success: true,
        data: result.rows,
        pagination: {
          total: result.count,
          page: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(result.count / limitNumber),
        },
      });
    } catch (error) {
      return handleError(res, 'Get Follow-Up Leads Error:', error, 'Unable to load leads.');
    }
  },
};

module.exports = leadFollowupController;
