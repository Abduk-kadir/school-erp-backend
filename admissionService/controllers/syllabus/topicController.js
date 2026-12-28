const { topic, chapter } = require('../../models');

const getTopics = async (req, res) => {
  try {
    const topics = await topic.findAll({
      include: [
        { model: chapter, as: 'Chapters', attributes: ['id', 'chapter_name'] },
      ],
    });

    const formattedTopics = topics.map((ch) => ({
      id: ch.id,
      topic_name: ch.topic_name,
      chapter_name: ch.Chapters ? ch.Chapters.chapter_name : null,
    }));

    res.json({ success: true, data: formattedTopics });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const addTopic = async (req, res) => {
  try {
    const created = await topic.create(req.body);
    res.json({ success: true, data: created });
  } catch (err) {
    console.error(err);
    res.status(400).json({ success: false, message: err.message });
  }
};

const updateTopic = async (req, res) => {
  try {
    const { id } = req.params;
    const record = await topic.findByPk(id);
    if (!record) return res.status(404).json({ success: false, message: 'topic not found' });

    await record.update(req.body);
    res.json({ success: true, data: record });
  } catch (err) {
    console.error(err);
    res.status(400).json({ success: false, message: err.message });
  }
};

const deleteTopic = async (req, res) => {
  try {
    const { id } = req.params;
    const record = await topic.findByPk(id);
    if (!record) return res.status(404).json({ success: false, message: 'topic not found' });

    await record.destroy();
    res.json({ success: true, message: 'topic deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const getTopicsByChapters = async (req, res) => {
  try {
    const { chapter_id } = req.params;
    const topics = await topic.findAll({
      where: {
        chapter_id,
      },
      attributes: ['id', 'topic_title'],
      order: [['id', 'ASC']],
    });

    return res.json({ success: true, data: topics });
  } catch (error) {
    console.error('Error fetching topic:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  getTopics,
  addTopic,
  updateTopic,
  deleteTopic,
  getTopicsByChapters,
};
