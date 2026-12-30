const { col } = require('sequelize');
const { ticket_category_user: TicketCategoryUser, sequelize } = require('../../models');
const {
  STAFF_FIRST_NAME_ATTRIBUTES,
  staffInclude,
  classInclude,
  divisionInclude,
  categoryInclude,
  getDataTableParams,
} = require('../../utils/ticketManagementHelper');

function handleError(res, error) {
  return res.status(500).json({ success: false, message: error.message });
}

function assignmentKey({ user_id, class_id, division_id }) {
  return {
    user_id,
    class_id: class_id || null,
    division_id: division_id || null,
  };
}

function buildRows(body, createdBy) {
  return body.category_ids.map((category_id) => ({
    category_id,
    ...assignmentKey(body),
    created_by: createdBy,
  }));
}

function hasNoCategories(category_ids) {
  return !category_ids || category_ids.length === 0;
}

const ticketCategoryAssignmentController = {
  getTicketCategoryAssignmentList: async (req, res) => {
    try {
      const { draw, start, length } = getDataTableParams(req.query);
      const search = req.query.search || '';
      const { user_id, class_id } = req.query;
      const where = {};

      if (user_id) where.user_id = user_id;
      if (class_id) where.class_id = class_id;

      const rows = await TicketCategoryUser.findAll({
        where,
        include: [
          staffInclude('user'),
          categoryInclude(),
          classInclude(),
          divisionInclude(),
          staffInclude('createdUser', STAFF_FIRST_NAME_ATTRIBUTES),
        ],
        order: [
          ['user_id', 'ASC'],
          ['category_id', 'ASC'],
        ],
      });

      const grouped = {};

      rows.forEach((row) => {
        const key = `${row.user_id}_${row.class_id || 0}_${row.division_id || 0}`;

        if (!grouped[key]) {
          grouped[key] = {
            id: row.id,
            user_id: row.user_id,
            class_id: row.class_id,
            division_id: row.division_id,
            created_at: row.created_at,
            user: row.user ? row.user.toJSON() : null,
            class: row.class,
            division: row.division,
            createdUser: row.createdUser,
            categories: [],
          };
        }

        if (row.category) {
          grouped[key].categories.push({ id: row.category.id, name: row.category.name });
        }
      });

      let data = Object.values(grouped);

      if (search) {
        const keyword = search.toLowerCase();

        data = data.filter((item) => {
          const userName = `${item.user?.first_name || ''} ${item.user?.last_name || ''}`.toLowerCase();
          const categoryNames = item.categories
            .map((x) => x.name)
            .join(', ')
            .toLowerCase();

          return userName.includes(keyword) || categoryNames.includes(keyword);
        });
      }

      const total = data.length;

      return res.json({
        draw,
        recordsTotal: total,
        recordsFiltered: total,
        data: data.slice(start, start + length),
      });
    } catch (err) {
      console.log(err);
      return handleError(res, err);
    }
  },

  getTicketCategoryAssignment: async (req, res) => {
    try {
      const where = assignmentKey({
        user_id: req.params.user_id,
        class_id: req.query.class_id,
        division_id: req.query.division_id,
      });

      const rows = await TicketCategoryUser.findAll({
        where,
        include: [categoryInclude()],
      });

      if (!rows.length) {
        return res.status(404).json({ success: false, message: 'Assignment not found.' });
      }

      return res.json({
        success: true,
        data: {
          ...where,
          category_ids: rows.map((x) => x.category_id),
          categories: rows.map((x) => x.category),
        },
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  createTicketCategoryAssignment: async (req, res) => {
    try {
      const body = req.body || {};

      if (!body.user_id) {
        return res.status(400).json({ success: false, message: 'User is required.' });
      }

      if (hasNoCategories(body.category_ids)) {
        return res.status(400).json({ success: false, message: 'Please select at least one category.' });
      }

      const created = await sequelize.transaction(async (transaction) => {
        const duplicate = await TicketCategoryUser.count({ where: assignmentKey(body), transaction });
        if (duplicate > 0) return false;

        await TicketCategoryUser.bulkCreate(buildRows(body, req.ticketStaff.id), { transaction });
        return true;
      });

      if (!created) {
        return res.status(400).json({ success: false, message: 'Assignment already exists.' });
      }

      return res.json({ success: true, message: 'Assignment created successfully.' });
    } catch (err) {
      return handleError(res, err);
    }
  },

  updateTicketCategoryAssignment: async (req, res) => {
    try {
      const body = req.body || {};

      if (hasNoCategories(body.category_ids)) {
        return res.status(400).json({ success: false, message: 'Please select at least one category.' });
      }

      await sequelize.transaction(async (transaction) => {
        await TicketCategoryUser.destroy({ where: assignmentKey(body), transaction });
        await TicketCategoryUser.bulkCreate(buildRows(body, req.ticketStaff.id), { transaction });
      });

      return res.json({ success: true, message: 'Assignment updated successfully.' });
    } catch (err) {
      return handleError(res, err);
    }
  },

  deleteTicketCategoryAssignment: async (req, res) => {
    try {
      const where = assignmentKey({
        user_id: req.params.user_id,
        class_id: req.query.class_id,
        division_id: req.query.division_id,
      });

      const deleted = await sequelize.transaction((transaction) =>
        TicketCategoryUser.destroy({ where, transaction })
      );

      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Assignment not found.' });
      }

      return res.json({ success: true, message: 'Assignment deleted successfully.' });
    } catch (err) {
      return handleError(res, err);
    }
  },

  ticketCategoryAssignmentDropdown: async (req, res) => {
    try {
      const users = await TicketCategoryUser.findAll({
        attributes: ['user_id'],
        // Every selected column is grouped so the query works with ONLY_FULL_GROUP_BY.
        group: [
          col('ticket_category_user.user_id'),
          col('user.id'),
          col('user.firstname'),
          col('user.surname'),
        ],
        include: [staffInclude('user')],
        order: [[col('user.firstname'), 'ASC']],
      });

      return res.json({ success: true, data: users });
    } catch (err) {
      return handleError(res, err);
    }
  },

  checkTicketCategoryAssignmentExists: async (req, res) => {
    try {
      const exists = await TicketCategoryUser.count({ where: assignmentKey(req.body || {}) });

      return res.json({ success: true, exists: exists > 0 });
    } catch (err) {
      return handleError(res, err);
    }
  },
};

module.exports = ticketCategoryAssignmentController;
