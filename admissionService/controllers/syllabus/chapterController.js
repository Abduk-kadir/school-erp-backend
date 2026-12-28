const {
  chapter,
  topic,
  class_master,
  term,
  division_master,
  Subject,
  sequelize,
} = require('../../models');
const { getStaffId } = require('./syllabusHelper');

const chapterInclude = [
  { model: class_master, as: 'Class', attributes: ['id', 'class_name'] },
  { model: term, as: 'Term', attributes: ['id', 'term_name'] },
  { model: division_master, as: 'Division', attributes: ['id', 'division_name'] },
  { model: Subject, as: 'subject', attributes: ['id', 'value'] },
];

function formatChapter(ch) {
  return {
    id: ch.id,
    class_id: ch.class_id,
    subject_id: ch.subject_id,
    division_id: ch.division_id,
    term_id: ch.term_id,
    chapter_name: ch.chapter_name,
    total_lectures: ch.total_lectures,
    class: ch.Class ? ch.Class.class_name : null,
    term: ch.Term ? ch.Term.term_name : null,
    division: ch.Division ? ch.Division.division_name : null,
    subject: ch.subject ? ch.subject.value : null,
  };
}

const getChapters = async (req, res) => {
  try {
    const chapters = await chapter.findAll({
      include: chapterInclude,
    });

    const formattedChapters = chapters.map(formatChapter);

    res.json({ success: true, data: formattedChapters });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const getChapterByID = async (req, res) => {
  try {
    const { id } = req.params;

    const record = await chapter.findOne({
      where: { id },
      include: chapterInclude,
    });

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Chapter not found',
      });
    }

    res.json({
      success: true,
      data: formatChapter(record),
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: 'Server Error',
    });
  }
};

const addChapter = async (req, res) => {
  const added_by = getStaffId(req);
  const transaction = await sequelize.transaction();

  try {
    const {
      term_id,
      class_id,
      division_ids,
      subject_id,
      chapter_name,
      total_lectures,
      topics,
    } = req.body;

    if (!division_ids || !Array.isArray(division_ids) || division_ids.length === 0) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Please select at least one division',
      });
    }

    let savedChapters = [];

    for (const division_id of division_ids) {
      const created = await chapter.create(
        {
          term_id,
          class_id,
          division_id,
          subject_id,
          chapter_name,
          total_lectures,
          added_by,
        },
        { transaction }
      );

      savedChapters.push(created);

      if (topics && Array.isArray(topics) && topics.length > 0) {
        const topicData = topics
          .filter((item) => item && String(item).trim() !== '')
          .map((item) => ({
            chapter_id: created.id,
            topic_title: item,
            added_by,
          }));

        if (topicData.length > 0) {
          await topic.bulkCreate(topicData, {
            transaction,
          });
        }
      }
    }

    await transaction.commit();

    return res.json({
      success: true,
      message: 'Chapter saved successfully',
      data: savedChapters,
    });
  } catch (error) {
    await transaction.rollback();

    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const updateChapter = async (req, res) => {
  try {
    const { id } = req.params;
    const record = await chapter.findByPk(id);
    if (!record) return res.status(404).json({ success: false, message: 'Chapter not found' });

    await record.update(req.body);
    res.json({ success: true, data: record });
  } catch (err) {
    console.error(err);
    res.status(400).json({ success: false, message: err.message });
  }
};

const deleteChapter = async (req, res) => {
  try {
    const { id } = req.params;
    const record = await chapter.findByPk(id);
    if (!record) return res.status(404).json({ success: false, message: 'Chapter not found' });

    await record.destroy();
    res.json({ success: true, message: 'Chapter deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const getChaptersByClassDivTerSubj = async (req, res) => {
  try {
    const { class_id, division_id, term_id, subject_id } = req.params;
    const chapters = await chapter.findAll({
      where: {
        class_id,
        division_id,
        term_id,
        subject_id,
      },
      attributes: ['id', 'chapter_name'],
      order: [['id', 'ASC']],
    });

    return res.json({ success: true, data: chapters });
  } catch (error) {
    console.error('Error fetching chapters:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  getChapters,
  getChapterByID,
  addChapter,
  updateChapter,
  deleteChapter,
  getChaptersByClassDivTerSubj,
};
