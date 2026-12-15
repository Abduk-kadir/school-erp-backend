const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Op, QueryTypes } = require('sequelize');
const {
  StaffRegistration,
  staffFcmtoken,
  department,
  designation,
  Role,
  class_master,
  division_master,
  sequelize,
} = require('../../models');
const generateToken = require('../../utils/generateToken');
const saveStaffFcmToken = require('../../utils/saveStaffFcmToken');
const { clearPermissionCache } = require('../../utils/accessPermission');
const { STAFF_DOCUMENT_UPLOAD_ROOT } = require('../../middlewares/multerConfig');
const { generateExcel } = require('../../utils/generateExcel');
const { getDataTable } = require('../../helper');

const STAFF_DOCUMENT_ROOT = STAFF_DOCUMENT_UPLOAD_ROOT;

function saveStaffFileWithId(file, staffId, typeMarker) {
  if (!file) return null;
  const originalName = file.originalname.replace(/\s+/g, '_');
  const newName = `${staffId}-${typeMarker}-${originalName}`;
  const oldPath = path.join(STAFF_DOCUMENT_ROOT, file.filename);
  const newPath = path.join(STAFF_DOCUMENT_ROOT, newName);
  try {
    fs.renameSync(oldPath, newPath);
  } catch (err) {
    console.error('Failed to move staff file:', err.message);
    return `/uploads/staffDocument/${file.filename}`;
  }
  return `/uploads/staffDocument/${newName}`;
}

function stripStaffFilePrefix(fileUrl) {
  if (!fileUrl) return fileUrl;
  return path.basename(fileUrl).replace(/^\d+-[ps]-/, '');
}

function removeStaffFile(fileUrl) {
  if (!fileUrl) return;
  const filePath = path.join(STAFF_DOCUMENT_ROOT, path.basename(fileUrl));
  if (fs.existsSync(filePath)) {
    fs.unlink(filePath, (err) => {
      if (err) console.error('Failed to delete staff file:', err.message);
    });
  }
}

const PASSWORD_SECRET = process.env.JWT_KEY || 'default_secret';
const PASSWORD_KEY = crypto.scryptSync(PASSWORD_SECRET, 'staff_pwd_salt', 32);

function encryptPassword(plain) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', PASSWORD_KEY, iv);
  let encrypted = cipher.update(String(plain), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `${iv.toString('hex')}:${encrypted}`;
}

function decryptPassword(stored) {
  if (!stored || !stored.includes(':')) return '';
  try {
    const [ivHex, encrypted] = stored.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    if (iv.length !== 16) return '';
    const decipher = crypto.createDecipheriv('aes-256-cbc', PASSWORD_KEY, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    return '';
  }
}

function verifyPassword(plain, stored) {
  const decrypted = decryptPassword(stored);
  return decrypted !== '' && decrypted === String(plain);
}

/**
 * Validates role_id from the request (multipart sends strings).
 * Returns { skip: true } when not provided, { roleId } when valid, or { error }.
 */
async function resolveRoleId(value) {
  if (value === undefined) return { skip: true };
  if (value === null || value === '' || value === 'null') return { roleId: null };
  const roleId = Number(value);
  if (!Number.isInteger(roleId)) return { error: 'role_id must be a numeric id' };
  const role = await Role.findByPk(roleId, { attributes: ['id'] });
  if (!role) return { error: 'Role not found' };
  return { roleId };
}

function toPublicStaff(row) {
  if (!row) return null;
  const o = typeof row.toJSON === 'function' ? row.toJSON() : { ...row };
  delete o.password;
  return o;
}

const registration = async (req, res) => {
  try {
    const {
      surname,
      firstname,
      mother_name,
      father_name,
      title,
      dob,
      gender,
      email,
      mobile_number,
      departmentid,
      designationid,
      userType,
      address,
      date_of_join,
      emergency_contact_number,
      password,
      role_id
    } = req.body;

    if (!email || !mobile_number || !password) {
      return res.status(400).json({
        success: false,
        message: 'email, mobile_number, and password are required'
      });
    }

    const roleCheck = await resolveRoleId(role_id);
    if (roleCheck.error) {
      return res.status(400).json({ success: false, message: roleCheck.error });
    }

    const existing = await StaffRegistration.findOne({
      where: {
        [Op.or]: [{ email: email.trim() }, { mobile_number: String(mobile_number).trim() }]
      }
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email or mobile number already exists'
      });
    }

    const staff = await StaffRegistration.create({
      surname,
      firstname,
      mother_name,
      father_name,
      title: title ?? null,
      dob,
      gender,
      email: email.trim(),
      mobile_number: String(mobile_number).trim(),
      departmentid: departmentid ?? null,
      designationid: designationid ?? null,
      userType,
      address,
      date_of_join,
      emergency_contact_number,
      password: encryptPassword(password),
      role_id: roleCheck.skip ? null : roleCheck.roleId
    });

    const photoFile = req.files?.staff_photo?.[0] || null;
    const signatureFile = req.files?.staff_sig_photo?.[0] || null;

    const staff_photo = saveStaffFileWithId(photoFile, staff.id, 'p');
    const staff_sig_photo = saveStaffFileWithId(signatureFile, staff.id, 's');

    if (staff_photo || staff_sig_photo) {
      await staff.update({ staff_photo, staff_sig_photo });
    }

    return res.status(201).json({
      success: true,
      message: 'Staff registered successfully',
      data: toPublicStaff(staff)
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password, fcmToken } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'email and password are required'
      });
    }

    const loginId = String(email).trim();
    // Same "email" field may hold email or mobile — try email first, then mobile_number
    let staff = await StaffRegistration.findOne({ where: { email: loginId } });
    if (!staff) {
      staff = await StaffRegistration.findOne({ where: { mobile_number: loginId } });
    }

    if (!staff || !verifyPassword(password, staff.password)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    if (fcmToken) {
      await saveStaffFcmToken(staff.id, fcmToken);
    }

    const token = generateToken({
      id: staff.id,
      userType: staff.userType,
      scope: 'staff'
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      //data: toPublicStaff(staff)
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

const logout = async (req, res) => {
  try {
    const fcmToken = req.body.fcmToken ?? req.body.device_token;
    if (!fcmToken) {
      return res.status(400).json({
        success: false,
        message: 'fcmToken is required',
      });
    }

    await staffFcmtoken.destroy({ where: { token: fcmToken } });
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};

const staffDetail = async (req, res) => {
  try {
    const staff = await StaffRegistration.findByPk(req.staff, {
      attributes: { exclude: ['password'] },
      include: [
        {
          model: department,
          as: 'departmentInfo',
          attributes: ['id', 'department_name'],
        },
        {
          model: designation,
          as: 'designationInfo',
          attributes: ['id', 'designation_name'],
        },
        {
          model: class_master,
          as: 'assignClassInfo',
          attributes: ['id', 'class_name', 'class_code'],
        },
        {
          model: division_master,
          as: 'assignDivisionInfo',
          attributes: ['id', 'division_name', 'division_code'],
        },
      ],
    });

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff not found'
      });
    }

    return res.status(200).json({
      success: true,
      data: toPublicStaff(staff)
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

const staffDetailById = async (req, res) => {
  try {
    const { id } = req.params;

    const rows = await sequelize.query(
      `SELECT
        sr.id,
        sr.surname,
        sr.firstname,
        sr.mother_name,
        sr.father_name,
        sr.title,
        sr.dob,
        sr.gender,
        sr.password,
        sr.email,
        sr.mobile_number,
        sr.departmentid,
        sr.designationid,
        sr.userType,
        sr.assignclass,
        sr.assigndivision,
        sr.address,
        sr.date_of_join,
        sr.emergency_contact_number,
        sr.staff_photo,
        sr.staff_sig_photo,
        dp.department_name,
        dg.designation_name,
        t.title AS title_name,
        cm.class_name,
        cm.class_code,
        dm.division_name,
        dm.division_code
      FROM StaffRegistrations AS sr
      LEFT JOIN departments AS dp ON sr.departmentid = dp.id
      LEFT JOIN designations AS dg ON sr.designationid = dg.id
      LEFT JOIN titles AS t ON sr.title = t.id
      LEFT JOIN class_masters AS cm ON sr.assignclass = cm.id
      LEFT JOIN division_masters AS dm ON sr.assigndivision = dm.id
      WHERE sr.id = :id
      LIMIT 1`,
      {
        replacements: { id },
        type: QueryTypes.SELECT,
      }
    );

    const staff = rows[0];

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff not found'
      });
    }

    staff.password = decryptPassword(staff.password);
    staff.staff_photo = stripStaffFilePrefix(staff.staff_photo);
    staff.staff_sig_photo = stripStaffFilePrefix(staff.staff_sig_photo);

    return res.status(200).json({
      success: true,
      data: staff
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

const editStaff = async (req, res) => {
  try {
    const { id } = req.params;

    const staff = await StaffRegistration.findByPk(id);
    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff not found'
      });
    }

    const {
      surname,
      firstname,
      mother_name,
      father_name,
      title,
      dob,
      gender,
      email,
      mobile_number,
      departmentid,
      designationid,
      userType,
      address,
      date_of_join,
      emergency_contact_number,
      password,
      role_id,
      rfid
    } = req.body;

    const roleCheck = await resolveRoleId(role_id);
    if (roleCheck.error) {
      return res.status(400).json({ success: false, message: roleCheck.error });
    }

    if (email || mobile_number) {
      const orConditions = [];
      if (email) orConditions.push({ email: email.trim() });
      if (mobile_number) orConditions.push({ mobile_number: String(mobile_number).trim() });

      const duplicate = await StaffRegistration.findOne({
        where: {
          [Op.and]: [
            { id: { [Op.ne]: staff.id } },
            { [Op.or]: orConditions }
          ]
        }
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: 'Another account with this email or mobile number already exists'
        });
      }
    }

    const updates = {};
    if (surname !== undefined) updates.surname = surname;
    if (firstname !== undefined) updates.firstname = firstname;
    if (mother_name !== undefined) updates.mother_name = mother_name;
    if (father_name !== undefined) updates.father_name = father_name;
    if (title !== undefined) updates.title = title ?? null;
    if (dob !== undefined) updates.dob = dob;
    if (gender !== undefined) updates.gender = gender;
    if (email !== undefined) updates.email = email.trim();
    if (mobile_number !== undefined) updates.mobile_number = String(mobile_number).trim();
    if (departmentid !== undefined) updates.departmentid = departmentid ?? null;
    if (designationid !== undefined) updates.designationid = designationid ?? null;
    if (userType !== undefined) updates.userType = userType;
    if (!roleCheck.skip) updates.role_id = roleCheck.roleId;
    if (address !== undefined) updates.address = address;
    if (rfid !== undefined) updates.rfid = rfid;
    if (date_of_join !== undefined) updates.date_of_join = date_of_join;
    if (emergency_contact_number !== undefined) updates.emergency_contact_number = emergency_contact_number;
    if (password) updates.password = encryptPassword(password);

    const photoFile = req.files?.staff_photo?.[0] || null;
    const signatureFile = req.files?.staff_sig_photo?.[0] || null;

    if (photoFile) {
      removeStaffFile(staff.staff_photo);
      updates.staff_photo = saveStaffFileWithId(photoFile, staff.id, 'p');
    }
    if (signatureFile) {
      removeStaffFile(staff.staff_sig_photo);
      updates.staff_sig_photo = saveStaffFileWithId(signatureFile, staff.id, 's');
    }

    await staff.update(updates);
    if (!roleCheck.skip) await clearPermissionCache(staff.id);

    return res.status(200).json({
      success: true,
      message: 'Staff updated successfully',
      data: toPublicStaff(staff)
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

const allStaff = async (req, res) => {
  try {
    const { department: departmentQuery, designation: designationQuery } = req.query;
    const where = {};

    if (departmentQuery !== undefined && departmentQuery !== '') {
      const departmentid = Number(departmentQuery);
      if (!Number.isInteger(departmentid)) {
        return res.status(400).json({ success: false, message: 'department must be a numeric id' });
      }
      where.departmentid = departmentid;
    }

    if (designationQuery !== undefined && designationQuery !== '') {
      const designationid = Number(designationQuery);
      if (!Number.isInteger(designationid)) {
        return res.status(400).json({ success: false, message: 'designation must be a numeric id' });
      }
      where.designationid = designationid;
    }

    const result = await getDataTable(
      req,
      StaffRegistration,
      ['surname', 'firstname', 'email', 'mobile_number'],
      where,
      [
        {
          model: department,
          as: 'departmentInfo',
          attributes: ['id', 'department_name'],
        },
        {
          model: designation,
          as: 'designationInfo',
          attributes: ['id', 'designation_name'],
        },
        {
          model: class_master,
          as: 'assignClassInfo',
          attributes: ['id', 'class_name', 'class_code'],
        },
        {
          model: division_master,
          as: 'assignDivisionInfo',
          attributes: ['id', 'division_name', 'division_code'],
        },
      ],
      [['id', 'ASC']]
    );

    return res.status(200).json({
      success: true,
      ...result,
      data: result.data.map((r) => toPublicStaff(r))
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

const assignClassAndDivision = async (req, res) => {
  try {
    const { id } = req.params;
    const { classid, divisionid } = req.body;

    const staff = await StaffRegistration.findByPk(id);
    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff not found',
      });
    }

    const updates = {};

    if (classid !== undefined) {
      if (classid === null || classid === '' || classid === 'null') {
        updates.assignclass = null;
      } else {
        const assignclass = Number(classid);
        if (!Number.isInteger(assignclass)) {
          return res.status(400).json({ success: false, message: 'classid must be a numeric id' });
        }
        const classRow = await class_master.findByPk(assignclass, { attributes: ['id'] });
        if (!classRow) {
          return res.status(400).json({ success: false, message: 'Class not found' });
        }
        updates.assignclass = assignclass;
      }
    }

    if (divisionid !== undefined) {
      if (divisionid === null || divisionid === '' || divisionid === 'null') {
        updates.assigndivision = null;
      } else {
        const assigndivision = Number(divisionid);
        if (!Number.isInteger(assigndivision)) {
          return res.status(400).json({ success: false, message: 'divisionid must be a numeric id' });
        }
        const divisionRow = await division_master.findByPk(assigndivision, { attributes: ['id'] });
        if (!divisionRow) {
          return res.status(400).json({ success: false, message: 'Division not found' });
        }
        updates.assigndivision = assigndivision;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'classid or divisionid is required',
      });
    }

    await staff.update(updates);

    return res.status(200).json({
      success: true,
      message: 'Class and division assigned successfully',
      data: toPublicStaff(staff),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};


const staffExcelDownload = async (req, res) => {
  try {
    const { department: departmentQuery, designation: designationQuery } = req.query;
    const where = {};

    if (departmentQuery !== undefined && departmentQuery !== '') {
      const departmentid = Number(departmentQuery);
      if (!Number.isInteger(departmentid)) {
        return res.status(400).json({ success: false, message: 'department must be a numeric id' });
      }
      where.departmentid = departmentid;
    }

    if (designationQuery !== undefined && designationQuery !== '') {
      const designationid = Number(designationQuery);
      if (!Number.isInteger(designationid)) {
        return res.status(400).json({ success: false, message: 'designation must be a numeric id' });
      }
      where.designationid = designationid;
    }

    const rows = await StaffRegistration.findAll({
      where,
      attributes: { exclude: ['password'] },
      include: [
        { model: department, as: 'departmentInfo', attributes: ['id', 'department_name'] },
        { model: designation, as: 'designationInfo', attributes: ['id', 'designation_name'] },
      ],
      order: [['surname', 'ASC'], ['firstname', 'ASC'], ['id', 'ASC']],
    });

    const columns = [
      'Id', 'Surname', 'First Name', 'Mother Name', 'Father Name', 'Title',
      'DOB', 'Gender', 'Email', 'Mobile Number',
      'Department Id', 'Department', 'Designation Id', 'Designation',
      'User Type', 'Role Id', 'Address', 'Date Of Join', 'Emergency Contact',
      'Staff Photo', 'Staff Signature', 'Created At', 'Updated At',
    ];

    const cell = (v) => (v == null ? '' : String(v));
    const data = rows.map((r) => {
      const o = r.toJSON();
      return [
        cell(o.id),
        cell(o.surname),
        cell(o.firstname),
        cell(o.mother_name),
        cell(o.father_name),
        cell(o.title),
        cell(o.dob),
        cell(o.gender),
        cell(o.email),
        cell(o.mobile_number),
        cell(o.departmentid),
        cell(o.departmentInfo?.department_name),
        cell(o.designationid),
        cell(o.designationInfo?.designation_name),
        cell(o.userType),
        cell(o.role_id),
        cell(o.address),
        cell(o.date_of_join),
        cell(o.emergency_contact_number),
        cell(o.staff_photo),
        cell(o.staff_sig_photo),
        cell(o.createdAt),
        cell(o.updatedAt),
      ];
    });

    const buffer = await generateExcel({
      title: 'Staff Registration',
      columns,
      data,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename=staff-registration.xlsx');
    res.send(buffer);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};


module.exports = {
  registration,
  login,
  logout,
  staffDetail,
  staffDetailById,
  editStaff,
  allStaff,
  assignClassAndDivision,
  staffExcelDownload,
};
