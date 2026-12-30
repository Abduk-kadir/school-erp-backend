import { Sequelize } from "sequelize";
import { getDB } from '../config/db.js';
import { initModels } from '../models/index.js';
import { redis } from '../config/redis.js';
import dotenv from 'dotenv';
import serialize from "php-serialize";

import { getModels, getModel } from "../utils/modelHelper.js";
import { handleError } from "../utils/responseHandler.js";

export async function listAcademicYears(req, res) {
  const db = getDB();
  const { AcademicYear } = initModels(db);

  const cacheKey = 'academic_years_list';
  const useRedis = process.env.USE_REDIS === "true";

  try {
    if (useRedis) {
      const cachedData = await redis.get(cacheKey);
      if (cachedData) {
        console.log('Cache Hit');
        return res.json(JSON.parse(cachedData));
      }
    }

    const years = await AcademicYear.findAll({
      attributes: ['id', ['academic_year_name', 'year']],
      order: [['id', 'DESC']],
    });
    if (useRedis) {
      await redis.set(cacheKey, JSON.stringify(years), 'EX', 60 * 5); // 5 minutes
    }
    res.json(years);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch academic years' });
  }
}
export async function listClassesList(req, res) {
  const db = getDB();
  const { Class } = initModels(db);

  const cacheKey = "class_list";
  const useRedis = process.env.USE_REDIS === "true";

  try {
    //Try Redis cache first
    if (useRedis) {
      const cachedData = await redis.get(cacheKey);
      if (cachedData) {
        console.log("Cache Hit");
        const parsed = JSON.parse(cachedData);
        return res.json({ success: true, data: parsed });
      }
    }
    // Fetch from DB
    const classes = await Class.findAll({
      attributes: ["id", ["class", "class_name"]],
      order: [["id", "ASC"]],
    });
    // Save to Redis for 5 minutes
    if (useRedis) {
      await redis.set(cacheKey, JSON.stringify(classes), "EX", 60 * 5);
    }
    // Return unified format
    res.json({
      success: true,
      data: classes,
    });
  } catch (error) {
    console.error("Error fetching classes:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch classes",
      error: error.message,
    });
  }
}
export const getTermsByClass = async (req, res) => {
    try {
        const { Term } = getModels(req);
        const { class_id } = req.params;

        if (!class_id) {
            return res.status(400).json({
                success: false,
                message: "Class ID is required.",
            });
        }

        const terms = await Term.findAll({
            where: {
                [Op.and]: [
                    // class_id is validated before use in the SQL literal
                    sequelize.literal(
                        `FIND_IN_SET(${sequelize.escape(String(class_id))}, class_ids)`
                    ),
                ],
            },
            attributes: ["id", "term"],
            order: [["term", "ASC"]],
        });

        return res.json({ success: true, data: terms });
    } catch (error) {
        return handleError(res, error, "Failed to fetch terms.");
    }
};
export const getSubjectsByClass = async (req, res) => {
  const academic_year_id = req.session?.user?.user?.academic_year_id;
  const sequelize = await getDB(academic_year_id);
  const { Subject ,AssignClassCompulsarySubject, AssignClassCompulsarySubjectDetails } = initModels(sequelize);
  if (!AssignClassCompulsarySubject || !AssignClassCompulsarySubjectDetails || !Subject) {
    console.error("Model initialization failed:", {
      Subject,
      AssignClassCompulsarySubject,
      AssignClassCompulsarySubjectDetails,
    });
    return res.status(500).json({ success: false, message: "Model not initialized" });
  }
  try {
    const { class_id } = req.params;
    if (!class_id) {
      return res.json({ success: false, message: "Class ID is required" });
    }
    const mstRecords = await AssignClassCompulsarySubject.findAll({
      where: { class_id },
    });

    if (!mstRecords.length) {
      return res.json({ success: true, data: [] });
    }

    let allSubjectIds = [];

    for (const mst of mstRecords) {
      if (mst.compulsary_subject_ids) {
        allSubjectIds.push(...mst.compulsary_subject_ids.split(",").map((id) => parseInt(id)));
      }
      const details = await AssignClassCompulsarySubjectDetails.findAll({
        where: { master_id: mst.id },
      });
      for (const det of details) {
        if (det.optional_subject_ids) {
          allSubjectIds.push(...det.optional_subject_ids.split(",").map((id) => parseInt(id)));
        }
      }
    }
    allSubjectIds = [...new Set(allSubjectIds.filter((id) => !isNaN(id)))];

    if (allSubjectIds.length === 0) {
      return res.json({ success: true, data: [] });
    }
    const subjects = await Subject.findAll({
      where: { id: allSubjectIds },
      attributes: ["id", "subject_name"],
      order: [["subject_name", "ASC"]],
    });
    return res.json({ success: true, data: subjects });
  } catch (error) {
    console.error("Error fetching subjects:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};
export const getDivisionsByClass = async (req, res) => {
    try {
        const Division = getModel(req, "Division");

        const divisions = await Division.findAll({
            attributes: ["id", "division"],
            order: [["division", "ASC"]],
        });

        return res.json({ success: true, data: divisions });
    } catch (error) {
        return handleError(res, error, "Failed to fetch divisions.");
    }
};
export async function getClassDivUsingBatchList(req, res) {
  const db = getDB();
  const { BatchTime, Class, Division } = initModels(db);
  const { batchId } = req.params;
    try {
      // FETCH BATCH DATA
      const batch = await BatchTime.findOne({
          where: { id: batchId }
      });

      if (!batch) {
          return res.status(404).json({ success: false, message: "Batch not found" });
      }

      // 1️⃣ PROCESS CLASSES (comma separated)
      const classIds = batch.class_id ? batch.class_id.split(",") : [];

      const classes = await Class.findAll({
          where: { id: classIds },
          attributes: ["id", "class"]
      });

      // 2️⃣ PROCESS DIVISIONS (serialized class-wise divisions)
      let parsedDiv = {};

      if (batch.div_id) {
          try {
              parsedDiv = serialize.unserialize(batch.div_id);
          } catch (err) {
              console.log("Error parsing div_id:", err);
              parsedDiv = {};
          }
      }

      // Example parsedDiv = { 1:[1,2], 2:[3], 3:[5] }

      let divisionsMapped = {};

      for (let classId of Object.keys(parsedDiv)) {
          const divIds = parsedDiv[classId];

          const divisionRows = await Division.findAll({
              where: { id: divIds },
              attributes: ["id", "division"]
          });

          divisionsMapped[classId] = divisionRows;
      }

      return res.json({
          success: true,
          classes: classes,
          divisions: divisionsMapped
      });

  } catch (err) {
    console.error("Error fetching batch details:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}
export async function getClassAndDivByBatchIds(req, res) {
  const db = getDB();
  const { BatchTime, Class, Division } = initModels(db);
  const { batch_ids, class_ids = [] } = req.body; // POST BODY
  // Validation
  if (!Array.isArray(batch_ids) || batch_ids.length === 0) {
    return res.status(400).json({
      success: false,
      message: "batch_ids is required"
    });
  }
  try {
    // Fetch batches
    const batches = await BatchTime.findAll({
      where: { id: batch_ids }
    });
    if (!batches.length) {
      return res.status(404).json({
        success: false,
        message: "No batches found"
      });
    }
    // Collect class IDs from batches
    const allClassIds = new Set();

    batches.forEach(batch => {
      if (batch.class_id) {
        batch.class_id
          .toString()
          .split(",")
          .forEach(id => allClassIds.add(id.trim()));
      }
    });

    const classIdArray = [...allClassIds];

    // 3️⃣ Fetch classes
    const classes = await Class.findAll({
      where: { id: classIdArray },
      attributes: ["id", "class"]
    });

    // Create classId => className map
    const classMap = {};
    classes.forEach(cls => {
      classMap[cls.id] = cls.class; // e.g. I, II, III
    });

    // Process divisions
    const divisionMap = {};

    for (const batch of batches) {
      if (!batch.div_id) continue;

      let parsedDiv;
      try {
        parsedDiv = serialize.unserialize(batch.div_id);
      } catch (e) {
        continue;
      }

      for (const classId of Object.keys(parsedDiv)) {
        // Apply class filter if provided
        if (class_ids.length && !class_ids.includes(classId.toString())) {
          continue;
        }

        const divIds = parsedDiv[classId];

        if (!Array.isArray(divIds) || !divIds.length) continue;

        const divisionRows = await Division.findAll({
          where: { id: divIds },
          attributes: ["id", "division"]
        });

        if (!divisionMap[classId]) {
          divisionMap[classId] = [];
        }

        divisionRows.forEach(div => {
          if (!divisionMap[classId].some(d => d.id === div.id)) {
            divisionMap[classId].push(div);
          }
        });
      }
    }

    // Flatten divisions to required format
    const divisions = [];

    Object.keys(divisionMap).forEach(classId => {
      divisionMap[classId].forEach(div => {
        divisions.push({
          id: `${classId}-${div.id}`,                      // combined id
          division: `${classMap[classId]}-${div.division}` // I-F, I-E
        });
      });
    });

    // Final response
    return res.json({
      success: true,
      classes,
      divisions
    });

  } catch (err) {
    console.error("Error fetching batch details:", err);
    return res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}
export async function listBatchList(req, res) {
  const db = getDB();
  const { BatchTime } = initModels(db);

  const cacheKey = 'batch_list';
  const useRedis = process.env.USE_REDIS === "true";

  try {
    if (useRedis) {
      const cachedData = await redis.get(cacheKey);
      if (cachedData) {
        console.log('Cache Hit');
        return res.json(JSON.parse(cachedData));
      }
    }

    const batch = await BatchTime.findAll({
      order: [['id', 'DESC']],
    });

    if (useRedis) {
      await redis.set(cacheKey, JSON.stringify(batch), 'EX', 60 * 5);
    }

    res.json(batch);

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch batch' });
  }
}
export const listTeachersList = async (req, res) => {
    try {
        const Users = getModel(req, "Users");
        const teachers = await Users.findAll({
            attributes: [
                ["id", "id"],
                [
                    Sequelize.literal(
                        `TRIM(CONCAT_WS(' ', first_name, father_name, last_name))`
                    ),
                    "teacher_name",
                ],
            ],
            order: [["first_name", "ASC"]],
        });

        return res.json({ success: true, data: teachers });
    } catch (error) {
        console.error("Error fetching teachers:", error);
        return handleError(res, error, "Failed to fetch teachers.");
    }
};