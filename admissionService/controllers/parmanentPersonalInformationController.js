const asyncHandler = require('express-async-handler');
const fs = require('fs');
const path = require('path');
const { par_student_personal_information, studentFcmtoken, sequelize, class_master, division_master, studenttype } = require('../models');
const { Op } = require('sequelize');
const generateToken = require('../utils/generateToken');
const saveStudentFcmToken = require('../utils/saveStudentFcmToken');
const { getDataTable } = require('../helper');
const { STUDENT_UPLOAD_ROOT } = require('../middlewares/multerConfig');

const ParmanentPersonalInformation = {
  login: asyncHandler(async (req, res) => {
    const { email, reg_no, password, fcmToken } = req.body;
    console.log('fcm token is***********:', fcmToken);

    if (!password || !reg_no || !email) {
      return res.status(400).json({
        success: false,
        message: 'email, password and reg_no are required',
      });
    }

    // Same "email" field may hold an email or a mobile number — no extra body fields
    const loginId = String(email).trim();
    const isMobile = /^[+\d][\d\s-]{6,}$/.test(loginId) && !loginId.includes('@');
    const identityWhere = isMobile ? { contact_number: loginId.replace(/[\s-]/g, '') } : { email: loginId };

    const data = await par_student_personal_information.findOne({
      where: { [Op.and]: [identityWhere, { password }, { reg_no }] },
      raw: true,
    });
    if (!data) return res.status(404).json({ message: 'email or password is not correct' });

    if (fcmToken) {
      // Fan out by how they logged in: mobile → contact_number, else → email
      const siblingWhere = isMobile
        ? { contact_number: data.contact_number }
        : { email: data.email };
      const siblings = await par_student_personal_information.findAll({
        where: siblingWhere,
        attributes: ['id'],
        raw: true,
      });
      await Promise.all(siblings.map((s) => saveStudentFcmToken(s.id, fcmToken)));
    }

    const token = generateToken({ reg_no: data.id });
    res.status(200).json({ success: true, token, reg_no: data.reg_no });
  }),

  logout: asyncHandler(async (req, res) => {
    const fcmToken = req.body.fcmToken ?? req.body.device_token;
    const email = req.body.email;
    if (!fcmToken) {
      return res.status(400).json({
        success: false,
        message: 'fcmToken is required',
      });
    }

    // Same "email" field may hold email or mobile — resolve siblings the same way as login
    let siblingWhere = null;
    if (email) {
      const loginId = String(email).trim();
      const isMobile = /^[+\d][\d\s-]{6,}$/.test(loginId) && !loginId.includes('@');
      siblingWhere = isMobile
        ? { contact_number: loginId.replace(/[\s-]/g, '') }
        : { email: loginId };
    } else {
      const tokenRow = await studentFcmtoken.findOne({
        where: { token: fcmToken },
        raw: true,
      });
      if (tokenRow) {
        const student = await par_student_personal_information.findByPk(
          tokenRow.studentid,
          { attributes: ['email', 'contact_number'], raw: true }
        );
        if (student?.email) siblingWhere = { email: student.email };
        else if (student?.contact_number) siblingWhere = { contact_number: student.contact_number };
      }
    }

    if (siblingWhere) {
      const siblings = await par_student_personal_information.findAll({
        where: siblingWhere,
        attributes: ['id'],
        raw: true,
      });
      const siblingIds = siblings.map((s) => s.id);
      if (siblingIds.length) {
        await studentFcmtoken.destroy({
          where: { studentid: siblingIds, token: fcmToken },
        });
      }
    } else {
      await studentFcmtoken.destroy({ where: { token: fcmToken } });
    }

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  }),

 
  create: asyncHandler(async (req, res) => {
    const {
      reg_no,
      first_name,
      last_name,
      father_name,
      class: classId,
      feegroupid,
      division,
      contact_number,
      password,
      dob,
      blood_groop,
    } = req.body;

    const row = await par_student_personal_information.create({
      reg_no,
      first_name,
      last_name,
      father_name,
      class: classId,
      feegroupid,
      division,
      contact_number,
      password,
      dob,
      blood_groop,
    });

    res.status(201).json({ message: 'Created', data: row });
  }),

  getAll: asyncHandler(async (req, res) => {
    const q = req.query;
    const where = {};

    if (q.class !== undefined && q.class !== '') {
      where.class = parseInt(q.class, 10);
    }
    if (q.reg_no !== undefined && q.reg_no !== '') {
      where.reg_no = q.reg_no;
    }
    if (q.division !== undefined && q.division !== '') {
      where.division = parseInt(q.division, 10);
    }
    if (q.feegroupid !== undefined && q.feegroupid !== '') {
      where.feegroupid = parseInt(q.feegroupid, 10);
    }

   /* const rows = await par_student_personal_information.findAll({
      where: Object.keys(where).length ? where : {},
      include: [
        { model: class_master, as: 'classInfo', attributes: ['class_name'] },
        { model: division_master, as: 'divisionInfo', attributes: ['division_name'] },
        { model: studenttype, as: 'studenttypeInfo', attributes: ['studenttype'] },
      ],
    });
    res.status(200).json({ success: true, message: 'data fetched successfully', data: rows });
    */
    const result = await getDataTable(req, par_student_personal_information, ['first_name','last_name','father_name','reg_no','email','contact_number'], where, [
      { model: class_master, as: 'classInfo', attributes: ['class_name'] },
      { model: division_master, as: 'divisionInfo', attributes: ['division_name'] },
      { model: studenttype, as: 'studenttypeInfo', attributes: ['studenttype'] },
    ]);
    res.status(200).json(result);
  }),

  uploadStudentPhotoAndSignature: asyncHandler(async (req, res) => {
    const photos = req.files?.photos || [];

    if (!photos.length) {
      return res.status(400).json({ success: false, message: 'photos are required' });
    }

    const names = photos.map((f) => f.originalname);

    // photo_url already has the filename from student data — if file is on disk, it already exists
    const rows = await par_student_personal_information.findAll({
      where: { photo_url: { [Op.in]: names } },
      attributes: ['photo_url'],
      raw: true,
    });
    const photoUrlNames = new Set(rows.map((r) => r.photo_url));

    const existingNames = [];
    const toSave = [];

    for (const file of photos) {
      const name = file.originalname;
      if (photoUrlNames.has(name) && fs.existsSync(path.join(STUDENT_UPLOAD_ROOT, name))) {
        existingNames.push(name);
        if (file.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      } else {
        toSave.push(file);
      }
    }

    const saved = [];
    for (const file of toSave) {
      const targetPath = path.join(STUDENT_UPLOAD_ROOT, file.originalname);
      fs.renameSync(file.path, targetPath);
      saved.push(`/uploads/students/photoandsignature/${file.originalname}`);
    }

    if (existingNames.length && !saved.length) {
      return res.status(400).json({
        success: false,
        message: 'these photos are exists',
        photos: existingNames,
        data: [],
      });
    }

    return res.status(200).json({
      success: true,
      message: existingNames.length
        ? 'these photos are exists, rest saved'
        : 'photos uploaded successfully',
      photos: existingNames,
      data: saved,
    });
  }),



  getByEmail: asyncHandler(async (req, res) => {
    const email = req.params.email ?? req.params.Email;
    let data = await par_student_personal_information.findAll({ where: { email }, raw: true });
    if (!data.length) {
      data = await par_student_personal_information.findAll({
        where: { contact_number: email },
        raw: true,
      });
    }
    if (!data.length) return res.status(404).json({ message: 'envalid credential', success: false });
    res.status(200).json({ success: true, data: data });
  }),

  getAllByEmailAndPassword: asyncHandler(async (req, res) => {
    const email = req.params.email ?? req.params.Email;
    const password = req.params.password ?? req.body?.password;

    if (!email || !password) {
      return res.status(400).json({ message: 'email and password are required', success: false });
    }

    // Same "email" param may hold an email or a mobile number
    const loginId = String(email).trim();
    const isMobile = /^[+\d][\d\s-]{6,}$/.test(loginId) && !loginId.includes('@');
    const identityWhere = isMobile
      ? { contact_number: loginId.replace(/[\s-]/g, '') }
      : { email: loginId };

    const existing = await par_student_personal_information.findOne({
      where: { ...identityWhere, password },
    });
    if (!existing) {
      return res.status(404).json({ message: 'envalid credential', success: false });
    }

    const data = await par_student_personal_information.findAll({
      where: { ...identityWhere, password },
      raw: true,
    });

    res.status(200).json({ success: true, data });
  }),

  getByReg: asyncHandler(async (req, res) => {
    const regNoParam = req.params.reg_no ?? req.params.regNo;
    const reg_no = Number(regNoParam);
    if (!Number.isFinite(reg_no)) return res.status(400).json({ message: 'reg_no is required' });

    const row = await par_student_personal_information.findOne({
      where: { reg_no },
      include: [
        { model: class_master, as: 'classInfo', attributes: ['id', 'class_name'] },
        { model: division_master, as: 'divisionInfo', attributes: ['id', 'division_name'] },
      ],
    });
    if (!row) return res.status(404).json({ message: 'Student not found', success: false });

    const data = row.toJSON();
    data.class_name = data.classInfo?.class_name ?? null;
    data.division_name = data.divisionInfo?.division_name ?? null;

    res.status(200).json({ message: 'student is found', data, success: true });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const allowedFields = [
      'first_name',
      'last_name',
      'father_name',
      'email',
      'division',
      'contact_number',
      'rollnumber',
      'address',
      'rfid',
      'blood_groop',
    ];

    const updateData = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields to update',
      });
    }

    const row = await par_student_personal_information.findByPk(id);
    if (!row) return res.status(404).json({ message: 'Not found' });

    await row.update(updateData);

    res.status(200).json({ message: 'Updated', data: row });
  }),

  remove: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const row = await par_student_personal_information.findByPk(id);
    if (!row) return res.status(404).json({ message: 'Not found' });

    await row.destroy();
    res.status(200).json({ message: 'Deleted' });
  }),

  getAllColumns: asyncHandler(async (req, res) => {
    console.log('get all coluns is called***********************')
    const tableName = par_student_personal_information.getTableName();
    const columns = await sequelize.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = :tableName AND TABLE_SCHEMA = DATABASE()`,
      { replacements: { tableName }, type: sequelize.QueryTypes.SELECT }
    );

    const columnNames = columns.map(col => col.COLUMN_NAME).filter(name => name !== 'id');

    return res.status(200).json({
      success: true,
      data: columnNames
    });
  }),

  bulkUpdatePersonalInformation: asyncHandler(async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
      const { records } = req.body;

      if (!Array.isArray(records) || records.length === 0) {
        return res.status(400).json({ success: false, message: 'records array is required and must not be empty' });
      }

      let updatedCount = 0;

      for (const record of records) {
        const { reg_no, ...updateData } = record;

        if (!reg_no) continue;

        const columns = Object.keys(updateData);
        if (columns.length === 0) continue;

        const setClause = columns.map(c => `\`${c}\` = ?`).join(', ');
        const values = columns.map(c => updateData[c]);
        values.push(reg_no);

        const updateQuery = `
          UPDATE \`${par_student_personal_information.getTableName()}\`
          SET ${setClause}
          WHERE \`reg_no\` = ?
        `;

        const [result] = await sequelize.query(updateQuery, {
          replacements: values,
          type: sequelize.QueryTypes.UPDATE,
          transaction
        });

        updatedCount += result;
      }

      await transaction.commit();

      return res.status(200).json({
        success: true,
        message: `${updatedCount} record(s) updated successfully`
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Bulk update error:', error);
      return res.status(500).json({
        success: false,
        message: 'Server error while bulk updating records',
        error: error.message
      });
    }
  }),

};

module.exports = ParmanentPersonalInformation;
