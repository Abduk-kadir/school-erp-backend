const { Op } = require('sequelize');
const { lecture, lecture_detail, StaffRegistration, sequelize } = require('../../models');
const {
  getSyllabusReport,
  countFiltered,
  countAll,
  getSyllabusSummaryReportService,
} = require('./syllabusReportService');
const { getStaffId } = require('./syllabusHelper');

const getSyllabusTrackingReport = async (req, res) => {
  try {
    const filters = req.query || {};

    const start = Math.max(0, parseInt(filters.start || 0, 10));
    const length = Math.max(1, parseInt(filters.length || 10, 10));

    const order = {
      field: filters.sortField || '',
      dir: filters.sortDirection || 'asc',
    };

    const report = await getSyllabusReport(sequelize, filters, start, length, order);

    const staffIds = [
      ...new Set(
        (report || []).flatMap((row) => {
          const topics = row.topics || [];

          return topics.map((item) => item.user_id).filter(Boolean);
        })
      ),
    ];

    let staffMap = new Map();

    if (staffIds.length > 0) {
      const staffList = await StaffRegistration.findAll({
        where: {
          id: {
            [Op.in]: staffIds,
          },
        },
        attributes: ['id', 'firstname', 'father_name', 'surname'],
        raw: true,
      });

      staffMap = new Map(
        staffList.map((staff) => [
          String(staff.id),
          [staff.firstname, staff.father_name, staff.surname].filter(Boolean).join(' '),
        ])
      );
    }

    const formatDate = (dateValue) => {
      if (!dateValue) return '';

      const dateString = String(dateValue);

      const match = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/);

      if (match) {
        return `${match[3]}/${match[2]}/${match[1]}`;
      }

      const date = new Date(dateValue);

      if (isNaN(date.getTime())) return '';

      const day = String(date.getDate()).padStart(2, '0');
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const year = date.getFullYear();

      return `${day}/${month}/${year}`;
    };

    const data = [];

    for (const reportRow of report || []) {
      const row = typeof reportRow.get === 'function' ? reportRow.get({ plain: true }) : reportRow;

      let html_row = '';
      let ii = 1;
      const totalConsumed = Number(row.totalConsumed || 0);

      for (const topic of row.topics || []) {
        let staff_name = '';

        if (topic.user_id) {
          const fullName = staffMap.get(String(topic.user_id));

          if (fullName) {
            staff_name = ` - ${fullName}`;
          }
        }

        const date = topic.date ? ` - ${formatDate(topic.date)}` : '';

        html_row +=
          `${ii}. ${topic.title || topic.topic_name || topic.topic_title || ''}${date}${staff_name}<br>`;

        ii++;
      }

      const totalLectures = Number(row.total_lectures || 0);
      const pending = totalLectures - totalConsumed;

      data.push([
        row.term,
        row.teacher,
        row.class,
        row.division,
        row.subject_name,
        row.chapter_name,
        row.total_lectures,
        html_row,
        totalConsumed,
        pending,
      ]);
    }

    const recordsTotal = await countAll(sequelize);
    const recordsFiltered = await countFiltered(sequelize, filters);

    return res.status(200).json({
      draw: parseInt(filters.draw || 1, 10),
      recordsTotal,
      recordsFiltered,
      data,
    });
  } catch (err) {
    console.error('Syllabus Tracking Report Error:', err);

    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: err.message,
    });
  }
};

const addSyllabus = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const user_id = getStaffId(req);

    let {
      class_id,
      term_id,
      division_id,
      subject_id,
      chapter_id,
      topic_id,
      lecture_date,
      number_of_lecture,
      remarks,
    } = req.body;

    if (lecture_date) {
      const parts = String(lecture_date).split('/');
      if (parts.length === 3) {
        lecture_date = `${parts[2]}-${parts[1]}-${parts[0]}`;
      }
    }

    let topic_ids = '';
    if (Array.isArray(topic_id)) {
      topic_ids = topic_id.join(',');
    } else if (topic_id) {
      topic_ids = topic_id.toString();
    }

    let lectureRecord = await lecture.findOne({
      where: {
        class_id,
        division_id,
        term_id,
        subject_id,
        chapter_id,
        teacher_id: user_id,
      },
      attributes: ['id'],
      transaction,
    });

    if (!lectureRecord) {
      lectureRecord = await lecture.create(
        {
          class_id,
          term_id,
          division_id,
          subject_id,
          chapter_id,
          teacher_id: user_id,
        },
        { transaction }
      );
    }

    const lectureDetail = await lecture_detail.create(
      {
        topic_id: topic_ids,
        lecture_date,
        number_of_lecture,
        lecture_id: lectureRecord.id,
        remarks,
      },
      { transaction }
    );

    await transaction.commit();

    return res.status(200).json({
      success: true,
      message: 'Lecture saved successfully.',
      lecture_id: lectureRecord.id,
      lecture_detail_id: lectureDetail.id,
    });
  } catch (err) {
    await transaction.rollback();

    console.error('Error adding syllabus:', err);

    return res.status(500).json({
      success: false,
      message: 'Failed to save lecture',
      error: err.message,
    });
  }
};

const getSyllabusSummaryReport = async (req, res) => {
  try {
    const {
      start = 0,
      length = 10,
      draw = 1,
      search = '',
      class_id,
      division_id,
      subject_id,
      term_id,
      order,
    } = req.query;

    const columnMap = {
      0: 'class',
      1: 'division',
      2: 'subject_name',
      3: 'total_lecture_assigned',
      4: 'lecture_consumed',
      5: 'pending_lectures',
      6: 'total_assigned_topics',
      7: 'total_topic_taught',
    };

    let orderColumn = req.query.orderColumn || 'class';
    let orderDir = (req.query.orderDir || 'ASC').toUpperCase();

    if (order) {
      try {
        const parsed = typeof order === 'string' ? JSON.parse(order) : order;

        orderColumn = columnMap[parsed?.[0]?.column] || 'class';

        orderDir = parsed?.[0]?.dir?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
      } catch (err) {}
    }

    const result = await getSyllabusSummaryReportService(sequelize, {
      class_id,
      division_id,
      subject_id,
      term_id,
      start,
      length,
      search: search?.value || search || '',
      orderColumn,
      orderDir,
    });

    return res.json({
      draw: Number(draw),
      recordsTotal: result.totalRecords,
      recordsFiltered: result.filteredRecords,
      data: result.rows,
    });
  } catch (error) {
    console.error('Syllabus Summary Report Error:', error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  getSyllabusTrackingReport,
  addSyllabus,
  getSyllabusSummaryReport,
};
