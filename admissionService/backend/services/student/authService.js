import { Op } from 'sequelize';
import { initModels } from '../../models/index.js';

export async function findAnyStudent(sequelize, { username, password, regi_id }) {
  
  const replacements = { username, password };
  let regiCondition = '';

  if (regi_id) {
    replacements.regi_id = regi_id;
    regiCondition = 'AND regi_id = :regi_id';
  }

  return sequelize.query(`
      SELECT id, student_first_name, email, regi_id,
              course_applied AS class_id, division,
              7 AS form_steps_flag, 'permanent' AS source
      FROM tbl_student_personal_info
      WHERE ( email = :username OR mobile_no = :username ) AND password = :password
      ${regiCondition}

      UNION ALL

      SELECT id, student_first_name, email, regi_id,
              course_applied AS class_id, division,
              COALESCE(form_steps_flag, 0) AS form_steps_flag, 'temp' AS source
      FROM tbl_temp_personal_info
      WHERE registration_flag = 1 AND ( email = :username OR mobile_no = :username ) AND password = :password
      ${regiCondition}
    `, {
      replacements,
      type: sequelize.QueryTypes.SELECT
    }
  );

}
export const findPermanentStudent = async (sequelize, { username, password, regi_id }) => {
  const { Student } = initModels(sequelize);

  const where = {
    password,
    [Op.or]: [{ mobile_no: username }, { email: username }]
  };
  if (regi_id) where.regi_id = regi_id;

  return await Student.findAll({ where });
};

export const findTempStudent = async (sequelize, { username, password, regi_id }) => {
  const {TempStudent} = initModels(sequelize);

  const where = {
    password,
    registration_flag: 1,
    [Op.or]: [{ mobile_no: username }, { email: username }]
  };
  if (regi_id) where.regi_id = regi_id;

  return await TempStudent.findAll({ where });
};

export const findMultipleStudentEntries = async (sequelize, { username, password }) => {
  const {Student, TempStudent, Class} = initModels(sequelize);
  
  // Setup associations if needed
  Student.belongsTo(Class, { foreignKey: 'course_applied' });
  TempStudent.belongsTo(Class, { foreignKey: 'course_applied' });

  const permStudents = await Student.findAll({
    attributes: ['regi_id'],
    include: [{ model: Class, attributes: ['class'], required: true }],
    where: {
      password,
      [Op.or]: [{ mobile_no: username }, { email: username }]
    }
  });
  
  const tempStudents = await TempStudent.findAll({
    attributes: ['regi_id'],
    include: [{ model: Class, attributes: ['class'], required: true }],
    where: {
      password,
      registration_flag: 1,
      [Op.or]: [{ mobile_no: username }, { email: username }]
    }
  });

  return [...permStudents, ...tempStudents];
};

export const findTeacher = async (sequelize, { username, password }) => {
  const {Users} = initModels(sequelize);
  return await Users.findAll({
    where: {
      password,
      [Op.or]: [{ phone: username }, { email: username }]
    }
  });
};

export const findRoleById = async (sequelize, roleId) => {
  const {Role} = initModels(sequelize);
  return await Role.findOne({ where: { id: roleId } });
};