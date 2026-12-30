const { Op } = require('sequelize');
const {
  ticket: Ticket,
  ticket_category: TicketCategory,
  ticket_category_user: TicketCategoryUser,
} = require('../../models');
const {
  STAFF_FIRST_NAME_ATTRIBUTES,
  staffInclude,
  getDataTableParams,
} = require('../../utils/ticketManagementHelper');

function handleError(res, error) {
  return res.status(500).json({ success: false, message: error.message });
}

function notFound(res) {
  return res.status(404).json({ success: false, message: 'Category not found.' });
}

const ticketCategoryController = {
  getTicketCategoryList: async (req, res) => {
    try {
      const { draw, start, length } = getDataTableParams(req.query);
      const search = req.query.search || '';
      const sortField = req.query.sortField || 'id';
      const sortDirection = req.query.sortDirection || 'DESC';
      const is_active = req.query.is_active;
      const where = {};

      if (search) {
        where[Op.or] = [
          { name: { [Op.like]: `%${search}%` } },
          { description: { [Op.like]: `%${search}%` } },
        ];
      }

      if (is_active !== undefined && is_active !== null && is_active !== '') {
        where.is_active = is_active;
      }

      const { count, rows } = await TicketCategory.findAndCountAll({
        where,
        include: [staffInclude('createdUser', STAFF_FIRST_NAME_ATTRIBUTES)],
        offset: start,
        limit: length,
        order: [[sortField, sortDirection]],
      });

      return res.json({
        draw,
        recordsTotal: count,
        recordsFiltered: count,
        data: rows,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  getTicketCategory: async (req, res) => {
    try {
      const category = await TicketCategory.findByPk(req.params.id);
      if (!category) return notFound(res);

      return res.json({ success: true, data: category });
    } catch (err) {
      return handleError(res, err);
    }
  },

  createTicketCategory: async (req, res) => {
    try {
      const { name, description, is_active } = req.body || {};

      const exists = await TicketCategory.findOne({ where: { name } });
      if (exists) {
        return res.status(400).json({ success: false, message: 'Category already exists.' });
      }

      await TicketCategory.create({
        name,
        description,
        is_active,
        created_by: req.ticketStaff.id,
      });

      return res.json({ success: true, message: 'Ticket category created successfully.' });
    } catch (err) {
      return handleError(res, err);
    }
  },

  updateTicketCategory: async (req, res) => {
    try {
      const { id } = req.params;
      const { name, description, is_active } = req.body || {};

      const category = await TicketCategory.findByPk(id);
      if (!category) return notFound(res);

      const duplicate = await TicketCategory.findOne({
        where: { id: { [Op.ne]: id }, name },
      });
      if (duplicate) {
        return res.status(400).json({ success: false, message: 'Category already exists.' });
      }

      await category.update({ name, description, is_active });

      return res.json({ success: true, message: 'Ticket category updated successfully.' });
    } catch (err) {
      return handleError(res, err);
    }
  },

  deleteTicketCategory: async (req, res) => {
    try {
      const { id } = req.params;

      const category = await TicketCategory.findByPk(id);
      if (!category) return notFound(res);

      const assigned = await TicketCategoryUser.count({ where: { category_id: id } });
      if (assigned > 0) {
        return res.status(400).json({
          success: false,
          message: 'Category is assigned to users. Delete not allowed.',
        });
      }

      const tickets = await Ticket.count({ where: { category_id: id } });
      if (tickets > 0) {
        return res.status(400).json({
          success: false,
          message: 'Category is used in tickets. Delete not allowed.',
        });
      }

      await category.destroy();

      return res.json({ success: true, message: 'Category deleted successfully.' });
    } catch (err) {
      return handleError(res, err);
    }
  },

  changeTicketCategoryStatus: async (req, res) => {
    try {
      const { id, is_active } = req.body || {};

      const category = await TicketCategory.findByPk(id);
      if (!category) return notFound(res);

      await category.update({ is_active });

      return res.json({ success: true, message: 'Status updated successfully.' });
    } catch (err) {
      return handleError(res, err);
    }
  },

  ticketCategoryDropdown: async (req, res) => {
    try {
      const categories = await TicketCategory.findAll({
        where: { is_active: 1 },
        attributes: ['id', 'name'],
        order: [['name', 'ASC']],
      });

      return res.json({ success: true, data: categories });
    } catch (err) {
      return handleError(res, err);
    }
  },

  ticketCategoryDetails: async (req, res) => {
    try {
      const category = await TicketCategory.findOne({
        where: { id: req.params.id },
        include: [staffInclude('createdUser', STAFF_FIRST_NAME_ATTRIBUTES)],
      });
      if (!category) return notFound(res);

      return res.json({ success: true, data: category });
    } catch (err) {
      return handleError(res, err);
    }
  },

  checkCategoryExists: async (req, res) => {
    try {
      const { id = 0, name } = req.body || {};

      const exists = await TicketCategory.findOne({
        where: { name, id: { [Op.ne]: id } },
      });

      return res.json({ success: true, exists: Boolean(exists) });
    } catch (err) {
      return handleError(res, err);
    }
  },
};

module.exports = ticketCategoryController;
