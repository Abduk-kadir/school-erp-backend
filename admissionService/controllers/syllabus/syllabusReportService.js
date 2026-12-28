const { QueryTypes } = require('sequelize');

function toInt(value, fallback = 0) {
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function buildTrackingFilters(filters = {}) {
  const where = [];
  const replacements = {};

  if (filters.class_id) {
    where.push('ch.class_id = :class_id');
    replacements.class_id = filters.class_id;
  }
  if (filters.division_id) {
    where.push('ch.division_id = :division_id');
    replacements.division_id = filters.division_id;
  }
  if (filters.subject_id) {
    where.push('ch.subject_id = :subject_id');
    replacements.subject_id = filters.subject_id;
  }
  if (filters.chapter_id) {
    where.push('ch.id = :chapter_id');
    replacements.chapter_id = filters.chapter_id;
  }
  if (filters.teacher_id) {
    where.push('l.teacher_id = :teacher_id');
    replacements.teacher_id = filters.teacher_id;
  }
  if (filters.topic_id) {
    where.push('tp.id = :topic_id');
    replacements.topic_id = filters.topic_id;
  }
  if (filters.lecture_date) {
    where.push(`(
      agg_ld.lecture_dates LIKE :lecture_date
      OR agg_ld.lecture_dates IS NULL
    )`);
    replacements.lecture_date = `%${filters.lecture_date}%`;
  }
  if (filters.search) {
    where.push(`(
      ch.chapter_name LIKE :search
      OR s.value LIKE :search
      OR c.class_name LIKE :search
      OR d.division_name LIKE :search
      OR sf.firstname LIKE :search
      OR sf.surname LIKE :search
      OR sf.father_name LIKE :search
    )`);
    replacements.search = `%${filters.search}%`;
  }

  return {
    whereClause: where.length > 0 ? `WHERE ${where.join(' AND ')}` : '',
    replacements,
  };
}

function parseTopics(topicsValue) {
  if (!topicsValue) return [];

  return String(topicsValue)
    .split('~~')
    .filter(Boolean)
    .map((item) => {
      const [title, date, user_id, number_of_lecture, remarks] = item.split('|');
      return {
        title,
        date,
        user_id,
        number_of_lecture: parseInt(number_of_lecture || 0, 10),
        remarks,
      };
    });
}

const getSyllabusReport = async (sequelize, filters = {}, start = 0, length = 10, order = null) => {
  const { whereClause, replacements } = buildTrackingFilters(filters);

  const columns = {
    term: 'term',
    teacher: 'teacher',
    class: 'class',
    division: 'division',
    subject_name: 'subject_name',
    chapter_name: 'ch.chapter_name',
    total_lectures: 'ch.total_lectures',
    totalConsumed: 'totalConsumed',
    pending: 'pending',
  };

  let orderBy = 'ORDER BY ch.chapter_name ASC';
  if (order?.field && columns[order.field]) {
    const dir = String(order.dir || 'asc').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    orderBy = `ORDER BY ${columns[order.field]} ${dir}`;
  }

  const offset = Math.max(0, toInt(start, 0));
  const limit = Math.max(1, toInt(length, 10));

  const sql = `
      SELECT
          ANY_VALUE(t.term_name) AS term,

          ANY_VALUE(CONCAT_WS(
              ' ',
              sf.firstname,
              sf.father_name,
              sf.surname
          )) AS teacher,

          ANY_VALUE(c.class_name) AS class,
          ANY_VALUE(d.division_name) AS division,
          ANY_VALUE(s.value) AS subject_name,

          ch.id AS chapter_id,
          ch.chapter_name,
          ch.total_lectures,

          IFNULL(
              GROUP_CONCAT(
                  DISTINCT CONCAT_WS(
                      '|',
                      tp.topic_title,
                      IFNULL(agg_ld.lecture_dates,''),
                      IFNULL(agg_ld.user_id,'0'),
                      IFNULL(agg_ld.total_lecture,'0'),
                      IFNULL(agg_ld.remarks,'')
                  )
                  ORDER BY tp.id
                  SEPARATOR '~~'
              ),
          '') AS topics,

          (
              SELECT IFNULL(SUM(ld2.number_of_lecture),0)
              FROM lecture_details ld2
              INNER JOIN lectures l2
                  ON l2.id = ld2.lecture_id
              WHERE l2.chapter_id = ch.id
          ) AS totalConsumed,

          (
              ch.total_lectures -
              (
                  SELECT IFNULL(SUM(ld2.number_of_lecture),0)
                  FROM lecture_details ld2
                  INNER JOIN lectures l2
                      ON l2.id = ld2.lecture_id
                  WHERE l2.chapter_id = ch.id
              )
          ) AS pending

      FROM chapters ch

      LEFT JOIN lectures l
          ON l.chapter_id = ch.id

      LEFT JOIN StaffRegistrations sf
          ON sf.id = l.teacher_id

      LEFT JOIN class_masters c
          ON c.id = ch.class_id

      LEFT JOIN division_masters d
          ON d.id = ch.division_id

      LEFT JOIN terms t
          ON t.id = ch.term_id

      LEFT JOIN Subjects s
          ON s.id = ch.subject_id

      LEFT JOIN topics tp
          ON tp.chapter_id = ch.id

      LEFT JOIN
      (
          SELECT
              tp2.id AS topic_id,
              MAX(l2.teacher_id) AS user_id,

              GROUP_CONCAT(
                  DISTINCT ld2.lecture_date
                  ORDER BY ld2.lecture_date
              ) AS lecture_dates,

              SUM(ld2.number_of_lecture) AS total_lecture,

              GROUP_CONCAT(
                  DISTINCT ld2.remarks
                  SEPARATOR ' '
              ) AS remarks

          FROM topics tp2

          LEFT JOIN lecture_details ld2
              ON FIND_IN_SET(tp2.id, ld2.topic_id) > 0

          LEFT JOIN lectures l2
              ON ld2.lecture_id = l2.id

          GROUP BY tp2.id

      ) agg_ld
          ON agg_ld.topic_id = tp.id

      ${whereClause}

      GROUP BY ch.id, ch.chapter_name, ch.total_lectures

      ${orderBy}

      LIMIT :limit OFFSET :offset
  `;

  const rows = await sequelize.query(sql, {
    replacements: {
      ...replacements,
      limit,
      offset,
    },
    type: QueryTypes.SELECT,
  });

  return rows.map((row) => ({
    ...row,
    topics: parseTopics(row.topics),
  }));
};

const countFiltered = async (sequelize, filters = {}) => {
  const { whereClause, replacements } = buildTrackingFilters(filters);

  const result = await sequelize.query(
    `
        SELECT COUNT(*) total
        FROM
        (
            SELECT ch.id

            FROM chapters ch

            LEFT JOIN lectures l
                ON l.chapter_id = ch.id

            LEFT JOIN StaffRegistrations sf
                ON sf.id = l.teacher_id

            LEFT JOIN class_masters c
                ON c.id = ch.class_id

            LEFT JOIN division_masters d
                ON d.id = ch.division_id

            LEFT JOIN Subjects s
                ON s.id = ch.subject_id

            ${whereClause}

            GROUP BY ch.id
        ) x
        `,
    {
      replacements,
      type: QueryTypes.SELECT,
    }
  );

  return result[0]?.total || 0;
};

const countAll = async (sequelize) => {
  const result = await sequelize.query(
    `
        SELECT COUNT(*) total
        FROM chapters
        `,
    {
      type: QueryTypes.SELECT,
    }
  );

  return result[0]?.total || 0;
};

const getSyllabusSummaryReportService = async (
  sequelize,
  {
    class_id,
    division_id,
    subject_id,
    term_id,
    start = 0,
    length = 10,
    search = '',
    orderColumn = 'class',
    orderDir = 'ASC',
  }
) => {
  const replacements = {};

  const offset = Math.max(0, Number(start) || 0);
  const limit = Number(length) || 10;

  const allowedColumns = [
    'class',
    'division',
    'subject_name',
    'total_lecture_assigned',
    'lecture_consumed',
    'pending_lectures',
    'total_assigned_topics',
    'total_topic_taught',
  ];

  if (!allowedColumns.includes(orderColumn)) {
    orderColumn = 'class';
  }

  orderDir = orderDir === 'DESC' ? 'DESC' : 'ASC';

  const conditions = [];

  if (class_id) {
    conditions.push('base.class_id = :class_id');
    replacements.class_id = class_id;
  }

  if (division_id) {
    conditions.push('base.division_id = :division_id');
    replacements.division_id = division_id;
  }

  if (subject_id) {
    conditions.push('base.subject_id = :subject_id');
    replacements.subject_id = subject_id;
  }

  if (term_id) {
    conditions.push('l.term_id = :term_id');
    replacements.term_id = term_id;
  }

  if (search) {
    conditions.push(`(
      c.class_name LIKE :search
      OR d.division_name LIKE :search
      OR s.value LIKE :search
    )`);

    replacements.search = `%${search}%`;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const lectureFilter = term_id ? 'AND l.term_id = :term_id' : '';
  const baseFilter = term_id ? 'WHERE l.term_id = :term_id' : '';

  const fromQuery = `
    FROM (
      SELECT DISTINCT
        l.class_id,
        l.division_id,
        l.subject_id
      FROM lectures l
      ${baseFilter}
    ) base

    INNER JOIN class_masters c
      ON c.id = base.class_id

    INNER JOIN division_masters d
      ON d.id = base.division_id

    INNER JOIN Subjects s
      ON s.id = base.subject_id

    LEFT JOIN (
      SELECT
        x.class_id,
        x.division_id,
        x.subject_id,
        SUM(ch.total_lectures) AS total_lecture_assigned
      FROM (
        SELECT DISTINCT
          l.class_id,
          l.division_id,
          l.subject_id,
          l.chapter_id
        FROM lectures l
        ${baseFilter}
      ) x
      INNER JOIN chapters ch
        ON ch.id = x.chapter_id
      GROUP BY
        x.class_id,
        x.division_id,
        x.subject_id
    ) ch
      ON ch.class_id = base.class_id
      AND ch.division_id = base.division_id
      AND ch.subject_id = base.subject_id

    LEFT JOIN (
      SELECT
        x.class_id,
        x.division_id,
        x.subject_id,
        COUNT(t.id) AS total_topics
      FROM (
        SELECT DISTINCT
          l.class_id,
          l.division_id,
          l.subject_id,
          l.chapter_id
        FROM lectures l
        ${baseFilter}
      ) x
      INNER JOIN topics t
        ON t.chapter_id = x.chapter_id
      GROUP BY
        x.class_id,
        x.division_id,
        x.subject_id
    ) tp
      ON tp.class_id = base.class_id
      AND tp.division_id = base.division_id
      AND tp.subject_id = base.subject_id

    LEFT JOIN (
      SELECT
        l.class_id,
        l.division_id,
        l.subject_id,
        SUM(ld.number_of_lecture) AS lecture_consumed
      FROM lecture_details ld
      INNER JOIN lectures l
        ON l.id = ld.lecture_id
      WHERE 1 = 1
      ${lectureFilter}
      GROUP BY
        l.class_id,
        l.division_id,
        l.subject_id
    ) ld
      ON ld.class_id = base.class_id
      AND ld.division_id = base.division_id
      AND ld.subject_id = base.subject_id

    LEFT JOIN (
      SELECT
        l.class_id,
        l.division_id,
        l.subject_id,
        COUNT(DISTINCT t.id) AS total_topic_taught
      FROM lecture_details ld
      INNER JOIN lectures l
        ON l.id = ld.lecture_id
      INNER JOIN topics t
        ON FIND_IN_SET(t.id, ld.topic_id) > 0
      WHERE 1 = 1
      ${lectureFilter}
      GROUP BY
        l.class_id,
        l.division_id,
        l.subject_id
    ) taught
      ON taught.class_id = base.class_id
      AND taught.division_id = base.division_id
      AND taught.subject_id = base.subject_id

    ${whereClause}
  `;

  const totalResult = await sequelize.query(
    `
      SELECT COUNT(*) AS total
      FROM (
        SELECT DISTINCT
          l.class_id,
          l.division_id,
          l.subject_id
        FROM lectures l
        ${baseFilter}
      ) base
    `,
    {
      replacements,
      type: QueryTypes.SELECT,
    }
  );

  const filteredResult = await sequelize.query(
    `
      SELECT COUNT(*) AS total
      ${fromQuery}
    `,
    {
      replacements,
      type: QueryTypes.SELECT,
    }
  );

  const rows = await sequelize.query(
    `
      SELECT
        base.class_id,
        base.division_id,
        base.subject_id,

        c.class_name AS class,
        d.division_name AS division,
        s.value AS subject_name,

        IFNULL(ch.total_lecture_assigned, 0)
          AS total_lecture_assigned,

        IFNULL(ld.lecture_consumed, 0)
          AS lecture_consumed,

        (
          IFNULL(ch.total_lecture_assigned, 0)
          - IFNULL(ld.lecture_consumed, 0)
        ) AS pending_lectures,

        IFNULL(tp.total_topics, 0)
          AS total_assigned_topics,

        IFNULL(taught.total_topic_taught, 0)
          AS total_topic_taught

      ${fromQuery}

      ORDER BY ${orderColumn} ${orderDir}

      LIMIT :limit OFFSET :offset
    `,
    {
      replacements: {
        ...replacements,
        limit,
        offset,
      },
      type: QueryTypes.SELECT,
    }
  );

  return {
    totalRecords: Number(totalResult[0]?.total || 0),
    filteredRecords: Number(filteredResult[0]?.total || 0),
    rows,
  };
};

module.exports = {
  getSyllabusReport,
  countFiltered,
  countAll,
  getSyllabusSummaryReportService,
};
