const { admissionformsetting: AdmissionFormSetting, class_master } = require('../../models');
const { getDataTable } = require('../../helper');

const CLASS_INCLUDE = {
  model: class_master,
  as: 'class',
  attributes: ['id', 'class_name', 'class_code'],
  required: false,
};

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  if (value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true') return true;
  if (value === false || value === 0 || value === '0' || String(value).toLowerCase() === 'false') return false;
  return null;
}

function parseDateTime(value) {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function validatePayload(body = {}, { partial = false } = {}) {
  const payload = {};

  if (!partial || body.classid !== undefined) {
    const classid = Number(body.classid);
    if (!Number.isInteger(classid) || classid <= 0) {
      return { error: 'Please select a valid class.' };
    }
    payload.classid = classid;
  }

  if (!partial || body.registrationandadmission !== undefined) {
    const registrationandadmission = parseBoolean(body.registrationandadmission, false);
    if (registrationandadmission === null) {
      return { error: 'registrationandadmission must be true or false.' };
    }
    payload.registrationandadmission = registrationandadmission;
  }

  if (!partial || body.admission !== undefined) {
    const admission = parseBoolean(body.admission, false);
    if (admission === null) {
      return { error: 'admission must be true or false.' };
    }
    payload.admission = admission;
  }

  if (!partial || body.fromdate !== undefined) {
    const fromdate = parseDateTime(body.fromdate);
    if (fromdate === undefined) return { error: 'Invalid from date and time.' };
    payload.fromdate = fromdate;
  }

  if (!partial || body.todate !== undefined) {
    const todate = parseDateTime(body.todate);
    if (todate === undefined) return { error: 'Invalid to date and time.' };
    payload.todate = todate;
  }

  return { payload };
}

function validateDateRange(fromdate, todate) {
  if (fromdate && todate && new Date(todate) <= new Date(fromdate)) {
    return 'To date and time must be later than from date and time.';
  }
  return null;
}

const admissionFormSettingController = {
  createAdmissionFormSetting: async (req, res) => {
    try {
      const validation = validatePayload(req.body);
      if (validation.error) {
        return res.status(400).json({ success: false, message: validation.error });
      }

      const dateError = validateDateRange(validation.payload.fromdate, validation.payload.todate);
      if (dateError) {
        return res.status(400).json({ success: false, message: dateError });
      }

      const selectedClass = await class_master.findByPk(validation.payload.classid);
      if (!selectedClass) {
        return res.status(400).json({ success: false, message: 'Selected class does not exist.' });
      }

      const existing = await AdmissionFormSetting.findOne({ where: { classid: validation.payload.classid } });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'Admission form setting already exists for this class.',
        });
      }

      const record = await AdmissionFormSetting.create(validation.payload);
      const data = await AdmissionFormSetting.findByPk(record.id, { include: [CLASS_INCLUDE] });

      return res.status(201).json({
        success: true,
        message: 'Admission form setting created successfully.',
        data,
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  getAdmissionFormSettings: async (req, res) => {
    try {
      const where = {};
      if (req.query.classid) where.classid = req.query.classid;

      // DataTables reads recordsTotal and recordsFiltered for the entry count and page buttons.
      const result = await getDataTable(
        req,
        AdmissionFormSetting,
        ['classid'],
        where,
        [CLASS_INCLUDE],
        [['id', 'ASC']]
      );

      return res.status(200).json({
        success: true,
        draw: result.draw,
        recordsTotal: result.recordsTotal,
        recordsFiltered: result.recordsFiltered,
        data: result.data,
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  getAdmissionFormSettingById: async (req, res) => {
    try {
      const data = await AdmissionFormSetting.findByPk(req.params.id, { include: [CLASS_INCLUDE] });
      if (!data) {
        return res.status(404).json({ success: false, message: 'Admission form setting not found.' });
      }

      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  getAdmissionFormSettingByClass: async (req, res) => {
    try {
      const data = await AdmissionFormSetting.findOne({
        where: { classid: req.params.classid },
        include: [CLASS_INCLUDE],
      });
      if (!data) {
        return res.status(404).json({ success: false, message: 'Admission form setting not found.' });
      }

      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  updateAdmissionFormSetting: async (req, res) => {
    try {
      const record = await AdmissionFormSetting.findByPk(req.params.id);
      if (!record) {
        return res.status(404).json({ success: false, message: 'Admission form setting not found.' });
      }

      const validation = validatePayload(req.body, { partial: true });
      if (validation.error) {
        return res.status(400).json({ success: false, message: validation.error });
      }

      if (validation.payload.classid) {
        const selectedClass = await class_master.findByPk(validation.payload.classid);
        if (!selectedClass) {
          return res.status(400).json({ success: false, message: 'Selected class does not exist.' });
        }

        const existing = await AdmissionFormSetting.findOne({
          where: { classid: validation.payload.classid },
        });
        if (existing && Number(existing.id) !== Number(record.id)) {
          return res.status(409).json({
            success: false,
            message: 'Admission form setting already exists for this class.',
          });
        }
      }

      const fromdate = validation.payload.fromdate !== undefined ? validation.payload.fromdate : record.fromdate;
      const todate = validation.payload.todate !== undefined ? validation.payload.todate : record.todate;
      const dateError = validateDateRange(fromdate, todate);
      if (dateError) {
        return res.status(400).json({ success: false, message: dateError });
      }

      await record.update(validation.payload);
      const data = await AdmissionFormSetting.findByPk(record.id, { include: [CLASS_INCLUDE] });

      return res.status(200).json({
        success: true,
        message: 'Admission form setting updated successfully.',
        data,
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  deleteAdmissionFormSetting: async (req, res) => {
    try {
      const record = await AdmissionFormSetting.findByPk(req.params.id);
      if (!record) {
        return res.status(404).json({ success: false, message: 'Admission form setting not found.' });
      }

      await record.destroy();
      return res.status(200).json({
        success: true,
        message: 'Admission form setting deleted successfully.',
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },
};

module.exports = admissionFormSettingController;
