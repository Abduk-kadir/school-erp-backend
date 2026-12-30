import { Op } from "sequelize";
import { getDB } from "../../config/db.js";
import { initModels } from "../../models/index.js";
import { getModel } from "../../utils/modelHelper.js";
import { handleError } from "../../utils/responseHandler.js";
import { getAllSubjectIds } from "../../services/student/DashboardService.js";

const getFirstModelAttribute = (Model, candidates) => candidates.find((field) => Model?.rawAttributes?.[field]);
const normalizeFeedbackRespondentType = (value) => String(value || "").trim().toLowerCase();
const getAssignmentModel = (req) => getModel(req, "FeedbackQueAssignmentSettings");

const getFeedbackFormModel = (req) => getModel(req, "FeedbackForms");

// IMPORTANT: Keep this audience-field logic aligned with the frontend.
const normalizeFeedbackType = (form) => {
    const value = String(
        form?.feedback_for ??
        form?.target_type ??
        form?.audience_type ??
        form?.form_type ??
        form?.feedback_type ??
        ""
    )
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");

    if (value.includes("parent")) return "parent";
    if (value.includes("teacher")) return "teacher";
    if (value.includes("student")) return "student";

    return value;
};

const isTeacherRequired = (form) => {
    const type = normalizeFeedbackType(form);

    return type === "student" || type === "teacher";
};

const parseQuestionIds = (value) => {
    const values = Array.isArray(value)
        ? value
        : String(value ?? "").split(",");

    return [
        ...new Set(
            values
                .map((item) => String(item).trim())
                .filter(Boolean)
        ),
    ];
};

const validatePositiveId = (value, label, required = true) => {
    if (
        !required &&
        (value === undefined || value === null || value === "")
    ) {
        return null;
    }

    const id = Number(value);

    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error(`Please select a valid ${label}.`);
    }

    return id;
};

const validateAssignment = async (req, body) => {
    const FeedbackForms = getFeedbackFormModel(req);
    const Assignment = getAssignmentModel(req);

    const feedbackFormId = validatePositiveId(
        body.form_id,
        "feedback form"
    );

    const form = await FeedbackForms.findByPk(feedbackFormId);

    if (!form) {
        throw new Error("The selected feedback form does not exist.");
    }

    const feedbackType = normalizeFeedbackType(form);

    const optionalAudience = ["teacher", "parent"].includes(
        feedbackType
    );

    const requiresClassDivision = !optionalAudience;
    const requiresTeacher = !optionalAudience;

    // Convert empty values to null and validate IDs only when supplied.
    const getOptionalId = (value, fieldName, required) => {
        if (
            value === undefined ||
            value === null ||
            String(value).trim() === ""
        ) {
            if (required) {
                throw new Error(
                    `Please select a valid ${fieldName}.`
                );
            }

            return null;
        }

        return validatePositiveId(value, fieldName);
    };

    const classId = getOptionalId(
        body.class_id,
        "class",
        requiresClassDivision
    );

    const divisionId = getOptionalId(
        body.division_id,
        "division",
        requiresClassDivision
    );

    const teacherId = getOptionalId(
        body.teacher_id,
        "teacher",
        requiresTeacher
    );

    const subjectId = getOptionalId(
        body.subject_id,
        "subject",
        false
    );

    // Teacher validation is now based on the form audience.
    if (requiresTeacher && !teacherId) {
        throw new Error(
            "Teacher selection is mandatory for Student feedback."
        );
    }

    const questionIds = parseQuestionIds(body.question_ids);

    if (!questionIds.length) {
        throw new Error("Please select at least one question.");
    }

    if (
        questionIds.some(
            (id) =>
                !/^[1-9]\d*$/.test(String(id)) ||
                !Number.isSafeInteger(Number(id))
        )
    ) {
        throw new Error("Invalid question ID list.");
    }

    const status = String(
        body.status || "active"
    ).toLowerCase();

    if (!["active", "inactive"].includes(status)) {
        throw new Error(
            "Status must be active or inactive."
        );
    }

    return {
        Assignment,
        payload: {
            form_id: feedbackFormId,
            class_id: classId,
            division_id: divisionId,
            subject_id: subjectId,
            teacher_id: teacherId,
            question_ids: questionIds.join(","),
            status,
        },
    };
};

const handleValidationError = (res, error, fallback) => {
    if (error?.name === "SequelizeUniqueConstraintError") {
        return res.status(409).json({
            success: false,
            message: "This question assignment already exists.",
        });
    }

    if (error?.name === "SequelizeValidationError") {
        return res.status(400).json({
            success: false,
            message: error.errors?.[0]?.message || error.message,
        });
    }

    const message = error?.message || fallback;

    return res.status(400).json({
        success: false,
        message,
    });
};

// GET /admin/feedback/question-assignments
export const getQuestionAssignments = async (req, res) => {
    try {
        const Assignment = getAssignmentModel(req);
        const FeedbackForms = getFeedbackFormModel(req);

        const Class = getModel(req, "Class");
        const Division = getModel(req, "Division");
        const Teacher = getModel(req, "Users");
        const Subject = getModel(req, "Subject");

        const page = Math.max(
            1,
            parseInt(req.query.page, 10) || 1
        );

        const size = Math.min(
            500,
            Math.max(1, parseInt(req.query.size, 10) || 10)
        );

        const search = String(req.query.search || "").trim();

        const allowedSortFields = [
            "id",
            "form_id",
            "class_id",
            "division_id",
            "subject_id",
            "teacher_id",
            "status",
        ];

        const requestedSortField = String(
            req.query.sortField || "id"
        );

        const sortField = allowedSortFields.includes(
            requestedSortField
        )
            ? requestedSortField
            : "id";

        const sortOrder =
            String(req.query.sortOrder || "asc").toLowerCase() ===
            "desc"
                ? "DESC"
                : "ASC";

        let filters = {};

        try {
            filters = req.query.filters
                ? JSON.parse(req.query.filters)
                : {};
        } catch {
            filters = {};
        }

        const where = {};

        if (search) {
            const searchConditions = [
                { question_ids: { [Op.like]: `%${search}%` } },
                { status: { [Op.like]: `%${search}%` } },
            ];

            if (/^\d+$/.test(search)) {
                const numericSearch = Number(search);

                searchConditions.push(
                    { id: numericSearch },
                    { form_id: numericSearch },
                    { class_id: numericSearch },
                    { division_id: numericSearch },
                    { subject_id: numericSearch },
                    { teacher_id: numericSearch }
                );
            }

            where[Op.or] = searchConditions;
        }

        for (const field of [
            "form_id",
            "class_id",
            "division_id",
            "subject_id",
            "teacher_id",
            "status",
        ]) {
            const value = filters?.[field];

            if (
                value !== undefined &&
                value !== null &&
                value !== ""
            ) {
                where[field] = value;
            }
        }

        const { count, rows } =
            await Assignment.findAndCountAll({
                where,
                limit: size,
                offset: (page - 1) * size,
                order: [[sortField, sortOrder]],
            });

        const uniqueIds = (field) => [
            ...new Set(
                rows
                    .map((row) => row[field])
                    .filter(
                        (id) => id !== null && id !== undefined
                    )
                    .map(String)
            ),
        ];

        const formIds = uniqueIds("form_id");
        const classIds = uniqueIds("class_id");
        const divisionIds = uniqueIds("division_id");
        const teacherIds = uniqueIds("teacher_id");
        const subjectIds = uniqueIds("subject_id");

        const [forms, classes, divisions, teachers, subjects] =
            await Promise.all([
                formIds.length
                    ? FeedbackForms.findAll({
                          where: { id: { [Op.in]: formIds } },
                          attributes: [
                              "id",
                              "feedback_name",
                              "start_at",
                              "end_at",
                          ],
                      })
                    : [],

                classIds.length
                    ? Class.findAll({
                          where: { id: { [Op.in]: classIds } },
                      })
                    : [],

                divisionIds.length
                    ? Division.findAll({
                          where: { id: { [Op.in]: divisionIds } },
                      })
                    : [],

                teacherIds.length
                    ? Teacher.findAll({
                          where: { id: { [Op.in]: teacherIds } },
                      })
                    : [],

                subjectIds.length
                    ? Subject.findAll({
                          where: { id: { [Op.in]: subjectIds } },
                      })
                    : [],
            ]);

        const makeMap = (items, idField = "id") =>
            new Map(
                items.map((item) => [
                    String(item[idField]),
                    item.toJSON(),
                ])
            );

        const formMap = makeMap(forms);
        const classMap = makeMap(classes);
        const divisionMap = makeMap(divisions);
        const teacherMap = makeMap(teachers);
        const subjectMap = makeMap(subjects);

        const data = rows.map((row) => {
            const assignment = row.toJSON();

            const form = formMap.get(String(row.form_id));
            const classData = classMap.get(String(row.class_id));
            const division = divisionMap.get(
                String(row.division_id)
            );
            const teacher = teacherMap.get(
                String(row.teacher_id)
            );
            const subject = subjectMap.get(
                String(row.subject_id)
            );

            return {
                ...assignment,

                feedback_form_name:
                    form?.feedback_name || "-",

                feedback_start_at: form?.start_at || null,
                feedback_end_at: form?.end_at || null,

                class_name:
                    classData?.class ??
                    classData?.name ??
                    "-",

                division_name:
                    division?.division_name ??
                    division?.division ??
                    division?.name ??
                    "-",

                teacher_name: [
                    teacher?.first_name,
                    teacher?.father_name,
                    teacher?.last_name,
                ]
                    .filter(Boolean)
                    .join(" ") || "-",

                subject_name:
                    subject?.subject_name ??
                    subject?.name ??
                    "-",
            };
        });

        return res.status(200).json({
            success: true,
            data,
            total: count,
            page,
            size,
            totalPages: Math.ceil(count / size),
        });
    } catch (error) {
        console.error("getQuestionAssignments:", error);

        return res.status(500).json({
            success: false,
            message:
                error.message ||
                "Failed to load question assignments.",
        });
    }
};

const syncAssignmentRespondents = async (sequelize, assignment, transaction) => {
    const models = initModels(sequelize);

    const FeedbackForm = models.FeedbackForms;
    const Submission = models.FeedbackSubmissions;
    const Student = models.Student;

    if (!FeedbackForm || !Submission) {
        throw new Error(
            "FeedbackForms or FeedbackSubmissions model is missing."
        );
    }
    
    console.log(assignment.status);

    const form = await FeedbackForm.findByPk(assignment.form_id, {
        transaction,
    });

    if (!form) {
        throw new Error(
            `Feedback form ${assignment.form_id} was not found.`
        );
    }

    const feedbackType = normalizeFeedbackRespondentType(
        form.feedback_type
    );

    let created = 0;
    let existing = 0;
    let eligible = 0;

    const createIfMissing = async (where, defaults) => {
        const [row, wasCreated] = await Submission.findOrCreate({
            where,
            defaults,
            transaction,
        });

        if (wasCreated) {
            created += 1;
        } else {
            existing += 1;
        }

        return row;
    };

    // TEACHER FEEDBACK
    if (feedbackType === "teacher") {
        if (!assignment.teacher_id) {
            throw new Error(
                "Teacher feedback assignment requires teacher_id."
            );
        }

        eligible = 1;

        await createIfMissing(
            {
                form_id: assignment.form_id,
                setting_id: assignment.id,
                student_id: null,
                teacher_id: assignment.teacher_id,
            },
            {
                form_id: assignment.form_id,
                setting_id: assignment.id,
                student_id: null,
                teacher_id: assignment.teacher_id,
                submission_status: "in_progress",
                started_at: null,
                submitted_at: null,
            }
        );

        return { created, existing, eligible };
    }

    if (feedbackType !== "student" && feedbackType !== "parent") {
        throw new Error(
            `Unsupported feedback_type: ${form.feedback_type}`
        );
    }

    if (!Student) {
        throw new Error(
            "Student model is missing from initModels(sequelize)."
        );
    }

    const classField = getFirstModelAttribute(Student, [
        "course_applied",
    ]);

    const divisionField = getFirstModelAttribute(Student, [
        "division",
    ]);

    const studentIdField = Student.primaryKeyAttribute;

    if (!classField || !divisionField || !studentIdField) {
        throw new Error(
            "Student model must expose its primary key, class field, and division field. Check Student.rawAttributes."
        );
    }

    if (!assignment.class_id || !assignment.division_id) {
        throw new Error(
            "Student and Parent feedback assignments require class_id and division_id."
        );
    }

    const studentWhere = {
        [classField]: assignment.class_id,
        [divisionField]: assignment.division_id,
    };

    const students = await Student.findAll({
        where: studentWhere,
        transaction,
        raw: true,
    });
    //console.log(students);
    if (!students.length) {
        return { created, existing, eligible: 0 };
    }

    for (const student of students) {
        const studentId = student[studentIdField];
        if (!studentId) continue;
        if (assignment.subject_id != null) {
            const registerId = student.regi_id;

            if (!registerId) {
                continue;
            }

            const subjectIds = await getAllSubjectIds(
                sequelize,
                studentId,
                registerId,
                [assignment.class_id]
            );
            console.log(subjectIds);
            
            const isEligible = (subjectIds || []).some(
                (subjectId) =>
                    String(subjectId) === String(assignment.subject_id)
            );

            if (!isEligible) continue;
        }

        eligible += 1;
        await createIfMissing(
            {
                form_id: assignment.form_id,
                setting_id: assignment.id,
                student_id: studentId,
                teacher_id: assignment.teacher_id,
            },
            {
                form_id: assignment.form_id,
                setting_id: assignment.id,
                student_id: studentId,
                teacher_id: assignment.teacher_id,
                submission_status: "in_progress",
                started_at: null,
                submitted_at: null,
            }
        );
    }

    return { created, existing, eligible };
};

// POST /admin/feedback/question-assignments
export const addQuestionAssignment = async (req, res) => {
    try {
        const body = { ...req.body };

        // Normalize the optional division list.
        const divisionIds = [
            ...new Set(
                (
                    Array.isArray(body.division_ids)
                        ? body.division_ids
                        : body.division_id !== undefined &&
                            body.division_id !== null &&
                            body.division_id !== ""
                          ? [body.division_id]
                          : []
                )
                    .filter(
                        (id) =>
                            id !== null &&
                            id !== undefined &&
                            String(id).trim() !== ""
                    )
                    .map((id) => String(id).trim())
            ),
        ];

        // Validate only the divisions that were actually selected.
        const validatedDivisionIds = divisionIds.map((id) =>
            validatePositiveId(id, "division")
        );

        // Let validateAssignment enforce audience-specific requirements.
        // Student forms should require class/division/teacher as configured.
        // Teacher and Parent forms may use null values.
        const { Assignment, payload } = await validateAssignment(req, {
            ...body,
            division_id: validatedDivisionIds[0] ?? null,
        });

        const sequelize = Assignment.sequelize;

        const normalizeNullableId = (value) =>
            value === undefined ||
            value === null ||
            String(value).trim() === ""
                ? null
                : String(value).trim();

        // Create one record per selected division.
        // If no division was selected, create one record with division_id = null.
        const divisionsToCreate = validatedDivisionIds.length
            ? validatedDivisionIds
            : [null];

        const result = await sequelize.transaction(
            async (transaction) => {
                const createdRecords = [];

                const respondentStats = {
                    created: 0,
                    existing: 0,
                    eligible: 0,
                };

                for (const divisionId of divisionsToCreate) {
                    const assignmentPayload = {
                        ...payload,
                        class_id: normalizeNullableId(payload.class_id),
                        division_id: normalizeNullableId(divisionId),
                        teacher_id: normalizeNullableId(payload.teacher_id),
                        subject_id: normalizeNullableId(payload.subject_id),
                    };

                    const where = {
                        form_id: payload.form_id,
                        class_id: assignmentPayload.class_id,
                        division_id: assignmentPayload.division_id,
                        teacher_id: assignmentPayload.teacher_id,
                        subject_id: assignmentPayload.subject_id,
                    };

                    const existing = await Assignment.findOne({
                        where,
                        transaction,
                        lock: transaction.LOCK.UPDATE,
                    });

                    if (existing) {
                        const error = new Error(
                            `An assignment already exists for feedback form ${payload.form_id}, class ${assignmentPayload.class_id ?? "-"}, division ${assignmentPayload.division_id ?? "-"}, teacher ${assignmentPayload.teacher_id ?? "-"}, and subject ${assignmentPayload.subject_id ?? "-"}. Please edit the existing assignment.`
                        );

                        error.statusCode = 409;
                        throw error;
                    }

                    const created = await Assignment.create(
                        assignmentPayload,
                        { transaction }
                    );

                    createdRecords.push(created);

                    // This helper must support assignments with null class,
                    // division, or teacher IDs for Teacher/Parent audiences.
                    const stats = await syncAssignmentRespondents(
                        sequelize,
                        created,
                        transaction
                    );

                    respondentStats.created += stats.created ?? 0;
                    respondentStats.existing += stats.existing ?? 0;
                    respondentStats.eligible += stats.eligible ?? 0;
                }

                return {
                    records: createdRecords,
                    respondentStats,
                };
            }
        );

        return res.status(201).json({
            success: true,
            message: `${result.records.length} question assignment(s) created successfully. ${result.respondentStats.created} respondent submission record(s) created.`,
            data: result.records,
            respondent_summary: result.respondentStats,
        });
    } catch (error) {
        console.error("addQuestionAssignment:", error);

        if (error.statusCode === 409) {
            return res.status(409).json({
                success: false,
                message: error.message,
            });
        }

        return handleValidationError(
            res,
            error,
            "Failed to create question assignments."
        );
    }
};

export const updateQuestionAssignment = async (req, res) => {
    try {
        const Assignment = getAssignmentModel(req);

        const id = validatePositiveId(req.params.id, "assignment");

        const existing = await Assignment.findByPk(id);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Question assignment not found.",
            });
        }

        const body = { ...req.body };

        const divisionIds = [
            ...new Set(
                (
                    Array.isArray(body.division_ids)
                        ? body.division_ids
                        : body.division_id !== undefined &&
                            body.division_id !== null &&
                            body.division_id !== ""
                          ? [body.division_id]
                          : []
                )
                    .filter(
                        (value) =>
                            value !== null &&
                            value !== undefined &&
                            String(value).trim() !== ""
                    )
                    .map((value) => String(value).trim())
            ),
        ];

        const validatedDivisionIds = divisionIds.map((divisionId) =>
            validatePositiveId(divisionId, "division")
        );

        // Audience-specific required-field validation belongs in this helper.
        const { payload } = await validateAssignment(req, {
            ...body,
            division_id: validatedDivisionIds[0] ?? null,
        });

        const sequelize = Assignment.sequelize;

        const normalizeNullableId = (value) =>
            value === undefined ||
            value === null ||
            String(value).trim() === ""
                ? null
                : String(value).trim();

        // When no division is selected, update one assignment with a null
        // division instead of rejecting the request.
        const divisionsToUpdate = validatedDivisionIds.length
            ? validatedDivisionIds
            : [null];

        const result = await sequelize.transaction(
            async (transaction) => {
                const respondentStats = {
                    created: 0,
                    existing: 0,
                    eligible: 0,
                };

                const records = [];

                for (
                    let index = 0;
                    index < divisionsToUpdate.length;
                    index++
                ) {
                    const divisionId = divisionsToUpdate[index];

                    const assignmentPayload = {
                        ...payload,
                        class_id: normalizeNullableId(payload.class_id),
                        division_id: normalizeNullableId(divisionId),
                        teacher_id: normalizeNullableId(payload.teacher_id),
                        subject_id: normalizeNullableId(payload.subject_id),
                    };

                    const where = {
                        form_id: payload.form_id,
                        class_id: assignmentPayload.class_id,
                        division_id: assignmentPayload.division_id,
                        teacher_id: assignmentPayload.teacher_id,
                        subject_id: assignmentPayload.subject_id,
                    };

                    const duplicate = await Assignment.findOne({
                        where,
                        transaction,
                        lock: transaction.LOCK.UPDATE,
                    });

                    // Reuse the original row when it matches the first
                    // requested division (including a null division).
                    const isOriginalAssignment =
                        index === 0 &&
                        String(divisionId ?? "") ===
                            String(existing.division_id ?? "");

                    if (
                        duplicate &&
                        String(duplicate.id) !== String(existing.id)
                    ) {
                        const error = new Error(
                            `An assignment already exists for feedback form ${payload.form_id}, class ${assignmentPayload.class_id ?? "-"}, division ${assignmentPayload.division_id ?? "-"}, teacher ${assignmentPayload.teacher_id ?? "-"}, and subject ${assignmentPayload.subject_id ?? "-"}.`
                        );

                        error.statusCode = 409;
                        throw error;
                    }

                    let assignmentRecord;

                    if (index === 0) {
                        // Always update the original assignment for the
                        // first selected division, or for the null division.
                        assignmentRecord = await existing.update(
                            assignmentPayload,
                            { transaction }
                        );
                    } else if (duplicate) {
                        // Reuse a matching record when applicable.
                        assignmentRecord = duplicate;
                    } else {
                        // Create a separate record for additional divisions.
                        assignmentRecord = await Assignment.create(
                            assignmentPayload,
                            { transaction }
                        );
                    }

                    records.push(assignmentRecord);

                    // This helper must support null IDs for Teacher/Parent
                    // forms and return the respondent summary fields.
                    const stats = await syncAssignmentRespondents(
                        sequelize,
                        assignmentRecord,
                        transaction
                    );

                    respondentStats.created += stats.created ?? 0;
                    respondentStats.existing += stats.existing ?? 0;
                    respondentStats.eligible += stats.eligible ?? 0;
                }

                return {
                    records,
                    respondentStats,
                };
            }
        );

        return res.json({
            success: true,
            message: `Question assignment updated successfully. ${result.respondentStats.created} new respondent submission record(s) created.`,
            data: result.records,
            respondent_summary: result.respondentStats,
        });
    } catch (error) {
        console.error("updateQuestionAssignment:", error);

        if (error.statusCode === 409) {
            return res.status(409).json({
                success: false,
                message: error.message,
            });
        }

        return handleValidationError(
            res,
            error,
            "Failed to update question assignment."
        );
    }
};


// DELETE /admin/feedback/question-assignments/:id
export const deleteQuestionAssignment = async (req, res) => {
    try {
        const Assignment = getAssignmentModel(req);
        const id = validatePositiveId(req.params.id, "assignment");

        const existing = await Assignment.findByPk(id);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Question assignment not found.",
            });
        }

        await existing.destroy();

        return res.json({
            success: true,
            message: "Question assignment deleted successfully.",
        });
    } catch (error) {
        console.error("deleteQuestionAssignment:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to delete question assignment.",
        });
    }
};



export const getFeedbackFormsDropdown = async (req, res) => {
    try {
        const FeedbackForms = getModel(req, "FeedbackForms");
        const search = String(req.query.search || "").trim();

        const where = {};

        if (search) {
            where[Op.or] = [
                {
                    feedback_name: {
                        [Op.like]: `%${search}%`
                    }
                }
            ];
        }

        const rows = await FeedbackForms.findAll({
            attributes: [
                "id",
                "feedback_name",
                "feedback_type",
                "status"
            ],
            where,
            order: [
                ["feedback_name", "ASC"],
                ["id", "DESC"]
            ],
            limit: 500
        });

        return res.status(200).json({
            success: true,
            data: rows
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to load feedback forms dropdown."
        );
    }
};
export const getFeedbackCategoriesDropdown = async (req, res) => {
    try {
        const FeedbackCategory = getModel(req, "FeedbackCategory");
        const search = String(req.query.search || "").trim();

        const where = {};

        if (search) {
            where.category_name = {
                [Op.like]: `%${search}%`
            };
        }

        const rows = await FeedbackCategory.findAll({
            attributes: [
                "id",
                "category_name",
                "order_by"
            ],
            where,
            order: [
                ["order_by", "ASC"],
                ["category_name", "ASC"]
            ],
            limit: 500
        });

        return res.status(200).json({
            success: true,
            data: rows
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to load feedback categories dropdown."
        );
    }
};
export const getFeedbackQuestionsDropdown = async (req, res) => {
    try {
        const FeedbackQuestions = getModel(req, "FeedbackQuestions");

        const attributesMap = FeedbackQuestions.rawAttributes || {};

        const questionTextField = [
            "question_text",
            "question_name",
            "question",
            "que_text",
            "que_name",
            "title"
        ].find((field) => attributesMap[field]);

        if (!attributesMap.id || !questionTextField) {
            return res.status(500).json({
                success: false,
                message:
                    "Question model must contain an id and a supported question text field."
            });
        }

        const search = String(req.query.search || "").trim();
        const where = {};

        if (search) {
            where[questionTextField] = {
                [Op.like]: `%${search}%`
            };
        }

        if (
            req.query.category_id !== undefined &&
            String(req.query.category_id).trim() !== ""
        ) {
            const categoryId = validateId(req.query.category_id);

            if (!categoryId) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid category ID."
                });
            }

            if (!attributesMap.category_id) {
                return res.status(400).json({
                    success: false,
                    message:
                        "The question model does not contain category_id."
                });
            }

            where.category_id = categoryId;
        }

        const selectedAttributes = [
            "id","order_by",
            [questionTextField, "question_text"]
        ];

        if (attributesMap.category_id) {
            selectedAttributes.push("category_id");
        }

        if (attributesMap.status) {
            selectedAttributes.push("status");
        }

        const rows = await FeedbackQuestions.findAll({
            attributes: selectedAttributes,
            where,
            order: [
                ["order_by", "ASC"]
            ],
            limit: 500
        });

        return res.status(200).json({
            success: true,
            data: rows
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to load feedback questions dropdown."
        );
    }
};
