const { Op } = require('sequelize');
const fs = require('fs/promises');
const path = require('path');
const { visitor: Visitor, StaffRegistration } = require('../../models');
const { VISITOR_UPLOAD_ROOT } = require('../../middlewares/multerConfig');
const { getStaffId, getBaseUrl } = require('../../utils/visitorHelper');

function getVisitorPayload(body) {
  return {
    fullname: String(body.fullname || '').trim(),
    company_name: String(body.company_name || '').trim() || null,
    mobile_no: String(body.mobile_no || '').trim(),
    email_id: String(body.email_id || '').trim() || null,
    address: String(body.address || '').trim() || null,
  };
}

function validateVisitor(body) {
  const fullname = String(body.fullname || '').trim();
  const mobile_no = String(body.mobile_no || '').trim();
  const email_id = String(body.email_id || '').trim();

  if (!fullname) {
    return 'Full name is required.';
  }

  if (fullname.length > 150) {
    return 'Full name cannot exceed 150 characters.';
  }

  if (!mobile_no) {
    return 'Mobile number is required.';
  }

  if (mobile_no.length < 10 || mobile_no.length > 20) {
    return 'Mobile number must contain 10 to 20 characters.';
  }

  if (email_id && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email_id)) {
    return 'Please enter a valid email address.';
  }

  if (email_id.length > 150) {
    return 'Email cannot exceed 150 characters.';
  }

  return null;
}

function formatVisitor(req, record) {
  const data = record.toJSON();
  data.photo_url = data.photo ? `${getBaseUrl(req)}/uploads/visitors/${data.photo}` : null;
  return data;
}

async function removePhoto(filename) {
  if (!filename) return;

  const filePath = path.join(VISITOR_UPLOAD_ROOT, path.basename(filename));

  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('Unable to delete visitor photo:', error);
    }
  }
}

function handleError(res, error, message) {
  console.error(`${message}:`, error);

  return res.status(500).json({
    success: false,
    message,
    error: error.message,
  });
}

const visitorController = {
  getVisitors: async (req, res) => {
    try {
      const { search = '', page = 1, limit = 10, status = '' } = req.query;

      const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
      const limitNumber = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 200);

      const where = {};
      const searchText = String(search).trim();

      if (searchText) {
        where[Op.or] = [
          { fullname: { [Op.like]: `%${searchText}%` } },
          { company_name: { [Op.like]: `%${searchText}%` } },
          { mobile_no: { [Op.like]: `%${searchText}%` } },
          { email_id: { [Op.like]: `%${searchText}%` } },
        ];
      }

      // verification_flag: 0 = Pending, 1 = Verified
      if (status !== '') {
        const statusValue = Number(status);

        if (![0, 1].includes(statusValue)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid status. Use 0 for Pending or 1 for Verified.',
          });
        }

        where.verification_flag = statusValue;
      }

      const result = await Visitor.findAndCountAll({
        where,
        include: [
          {
            model: StaffRegistration,
            as: 'addedBy',
            attributes: ['id', ['firstname', 'first_name'], ['surname', 'last_name']],
            required: false,
          },
        ],
        order: [['id', 'DESC']],
        limit: limitNumber,
        offset: (pageNumber - 1) * limitNumber,
        distinct: true,
      });

      return res.json({
        success: true,
        data: result.rows.map((record) => formatVisitor(req, record)),
        total: result.count,
        pagination: {
          total: result.count,
          page: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(result.count / limitNumber),
        },
      });
    } catch (error) {
      return handleError(res, error, 'Unable to load visitors.');
    }
  },

  getVisitor: async (req, res) => {
    try {
      const record = await Visitor.findByPk(req.params.id);

      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Visitor not found.',
        });
      }

      return res.json({
        success: true,
        data: formatVisitor(req, record),
      });
    } catch (error) {
      return handleError(res, error, 'Unable to load visitor.');
    }
  },

  createVisitor: async (req, res) => {
    const uploadedPhoto = req.file?.filename || null;

    try {
      const body = req.body || {};
      const validationError = validateVisitor(body);

      if (validationError) {
        await removePhoto(uploadedPhoto);

        return res.status(400).json({
          success: false,
          message: validationError,
        });
      }

      const record = await Visitor.create({
        ...getVisitorPayload(body),
        photo: uploadedPhoto,
        added_by: await getStaffId(req),
      });

      return res.status(201).json({
        success: true,
        message: 'Visitor created successfully.',
        data: formatVisitor(req, record),
      });
    } catch (error) {
      await removePhoto(uploadedPhoto);
      return handleError(res, error, 'Unable to create visitor.');
    }
  },

  updateVisitor: async (req, res) => {
    const uploadedPhoto = req.file?.filename || null;

    try {
      const body = req.body || {};
      const record = await Visitor.findByPk(req.params.id);

      if (!record) {
        await removePhoto(uploadedPhoto);

        return res.status(404).json({
          success: false,
          message: 'Visitor not found.',
        });
      }

      const validationError = validateVisitor(body);

      if (validationError) {
        await removePhoto(uploadedPhoto);

        return res.status(400).json({
          success: false,
          message: validationError,
        });
      }

      const oldPhoto = record.photo;

      await record.update({
        ...getVisitorPayload(body),
        ...(uploadedPhoto ? { photo: uploadedPhoto } : {}),
      });

      if (uploadedPhoto && oldPhoto && oldPhoto !== uploadedPhoto) {
        await removePhoto(oldPhoto);
      }

      return res.json({
        success: true,
        message: 'Visitor updated successfully.',
        data: formatVisitor(req, record),
      });
    } catch (error) {
      await removePhoto(uploadedPhoto);
      return handleError(res, error, 'Unable to update visitor.');
    }
  },

  deleteVisitor: async (req, res) => {
    try {
      const record = await Visitor.findByPk(req.params.id);

      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Visitor not found.',
        });
      }

      const photo = record.photo;

      await record.destroy();
      await removePhoto(photo);

      return res.json({
        success: true,
        message: 'Visitor deleted successfully.',
      });
    } catch (error) {
      return handleError(res, error, 'Unable to delete visitor.');
    }
  },
};

module.exports = visitorController;
