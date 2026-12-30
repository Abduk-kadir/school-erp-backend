import { Op } from "sequelize";
import { getDB } from "../../config/db.js";
import { initModels } from "../../models/index.js";
import { getAcademicYearId } from "../../utils/academicYear.js";

const TIME_ZONE = "Asia/Kolkata";
const getISTDateTime = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map((part) => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
};

const parseFeedbackDateTime = (value) => {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return NaN;
    }

    if (value instanceof Date) {
        return value.getTime();
    }

    if (typeof value === "number") {
        return value;
    }

    const input = String(value).trim();

    if (!input) return NaN;

    // An explicit timezone means the timestamp already identifies
    // an absolute instant.
    if (/(Z|[+-]\d{2}:?\d{2})$/i.test(input)) {
        return Date.parse(input);
    }

    return Date.parse(
        `${input.replace(" ", "T")}+05:30`
    );
};

const toDate = (value) => {
    const timestamp = parseFeedbackDateTime(value);

    return Number.isFinite(timestamp)
        ? new Date(timestamp)
        : null;
};

const formatDatabaseDateTime = (value) => {
    if (!value) return null;

    if (typeof value === "string") {
        // Preserve MySQL DATETIME strings without timezone conversion.
        if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(value)) {
            return value.replace("T", " ").slice(0, 19);
        }
    }

    const date = toDate(value);

    if (!date) return null;

    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
    }).formatToParts(date);

    const values = Object.fromEntries(
        parts.map((part) => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
};

const getTeacherId = (req) => {
    const session = req.session?.user;

    if (
        String(session?.type || "").toLowerCase() !== "teacher"
    ) {
        return null;
    }

    return (
        session?.user?.user_id ??
        session?.user?.id ??
        session?.user_id ??
        session?.id ??
        req.user?.user_id ??
        req.user?.id ??
        null
    );
};

const getRequestAcademicYearId = (req) => {
    const session = req.session?.user;

    return (
        session?.user?.academic_year_id ??
        session?.academic_year_id ??
        session?.academic_year ??
        getAcademicYearId(req)
    );
};

const badRequest = (message, status = 400) => {
    const error = new Error(message);
    error.status = status;
    return error;
};

const sendError = (res, error) => {
    console.error("Teacher feedback API:", error);

    return res.status(error.status || 500).json({
        success: false,
        message:
            error.status && error.status < 500
                ? error.message
                : "Unable to process feedback request.",
        ...(process.env.NODE_ENV !== "production" && {
            detail: error.message,
        }),
    });
};

const getModels = async (req) => {
    const academicYearId = getRequestAcademicYearId(req);

    if (!academicYearId) {
        throw badRequest(
            "Academic year not found in session.",
            400
        );
    }

    const sequelize = await getDB(academicYearId);
    const models = await initModels(sequelize);

    const pick = (...names) => {
        for (const name of names) {
            if (models[name]) return models[name];
        }

        throw badRequest(
            `Required Sequelize model not registered. Tried: ${names.join(", ")}`,
            500
        );
    };

    return {
        sequelize,
        models,
        FeedbackForms: pick("FeedbackForms"),
        Assignments: pick("FeedbackQueAssignmentSettings"),
        Submissions: pick("FeedbackSubmissions"),
        Answers: pick("FeedbackAnswers"),
        AnswerOptions: pick("FeedbackAnswerOptions"),
        Questions: pick("FeedbackQuestions"),
        Options: pick("FeedbackOptions"),
        Subject: pick("Subject"),
        Teacher: pick("Users"),
        FeedbackCategory: pick(
            "FeedbackCategory",
            "FeedbackCategories"
        ),
    };
};

const attributes = (Model) =>
    Object.keys(Model.rawAttributes || {});

const findField = (Model, candidates) =>
    candidates.find((field) =>
        attributes(Model).includes(field)
    );

const requireField = (Model, candidates, label) => {
    const field = findField(Model, candidates);

    if (!field) {
        throw badRequest(
            `Cannot identify ${label} field in model ${Model.name}.`,
            500
        );
    }

    return field;
};

const plain = (instance) => {
    if (!instance) return null;

    return typeof instance.get === "function"
        ? instance.get({ plain: true })
        : instance;
};

const getAssignment = async (
    AssignmentModel,
    formId,
    assignmentId,
    transaction
) => {
    const idField = requireField(
        AssignmentModel,
        ["id", "setting_id", "assignment_id"],
        "assignment ID"
    );

    const formField = requireField(
        AssignmentModel,
        ["form_id", "feedback_form_id"],
        "assignment form ID"
    );

    const assignment = await AssignmentModel.findOne({
        where: {
            [idField]: assignmentId,
            [formField]: formId,
        },
        transaction,
    });

    if (!assignment) {
        throw badRequest(
            "Feedback assignment not found.",
            404
        );
    }

    return assignment;
};

const getTeacherAssignment = async (
    AssignmentModel,
    formId,
    assignmentId,
    teacherId,
    transaction
) => {
    const assignment = await getAssignment(
        AssignmentModel,
        formId,
        assignmentId,
        transaction
    );

    const data = plain(assignment);

    if (
        String(data.teacher_id ?? "") !==
        String(teacherId)
    ) {
        throw badRequest(
            "You are not authorized to access this feedback assignment.",
            403
        );
    }

    return assignment;
};

const ensureTeacherForm = (form) => {
    if (!form) {
        throw badRequest("Feedback form not found.", 404);
    }

    const data = plain(form);

    if (
        String(data.feedback_type || "").toLowerCase() !==
        "teacher"
    ) {
        throw badRequest(
            "This feedback form is not assigned to teachers.",
            403
        );
    }

    return data;
};

const parseQuestionIds = (value) => {
    const values = Array.isArray(value)
        ? value
        : String(value || "").split(",");

    return [
        ...new Set(
            values
                .map((id) => Number(String(id).trim()))
                .filter(
                    (id) =>
                        Number.isInteger(id) && id > 0
                )
        ),
    ];
};

const getQuestionAndOptionFields = (
    Questions,
    Options
) => ({
    questionId: requireField(
        Questions,
        ["id", "question_id"],
        "question ID"
    ),

    optionQuestionId: requireField(
        Options,
        [
            "question_id",
            "que_id",
            "feedback_question_id",
        ],
        "option question ID"
    ),

    optionId: requireField(
        Options,
        ["id", "option_id"],
        "option ID"
    ),
});

const loadQuestions = async (
    ctx,
    assignment,
    transaction
) => {
    const {
        Questions,
        Options,
        FeedbackCategory,
    } = ctx;

    const assignmentData = plain(assignment);

    const questionIds = parseQuestionIds(
        assignmentData.question_ids ??
            assignmentData.que_ids ??
            assignmentData.feedback_question_ids
    );

    if (!questionIds.length) return [];

    const {
        questionId,
        optionQuestionId,
        optionId,
    } = getQuestionAndOptionFields(
        Questions,
        Options
    );

    const questionOrderField = findField(
        Questions,
        [
            "order_by",
            "question_order",
            "sequence",
        ]
    );

    const optionOrderField = findField(
        Options,
        [
            "order_by",
            "option_order",
            "sequence",
            "option_sequence",
        ]
    );

    const questionRows = await Questions.findAll({
        where: {
            [questionId]: {
                [Op.in]: questionIds,
            },
        },
        transaction,
    });

    const questionMap = new Map(
        questionRows.map((item) => {
            const row = plain(item);

            return [
                Number(row[questionId]),
                row,
            ];
        })
    );

    // Preserve the assignment's question IDs and then sort by
    // the question's configured order_by value.
    const orderedQuestions = questionIds
        .map((id) => questionMap.get(id))
        .filter(Boolean)
        .sort((a, b) => {
            const orderA = Number(
                questionOrderField
                    ? a[questionOrderField]
                    : a[questionId]
            );

            const orderB = Number(
                questionOrderField
                    ? b[questionOrderField]
                    : b[questionId]
            );

            return (
                (Number.isFinite(orderA) ? orderA : 0) -
                    (Number.isFinite(orderB) ? orderB : 0) ||
                Number(a[questionId]) -
                    Number(b[questionId])
            );
        });

    const options = await Options.findAll({
        where: {
            [optionQuestionId]: {
                [Op.in]: questionIds,
            },
        },
        ...(optionOrderField && {
            order: [
                [optionQuestionId, "ASC"],
                [optionOrderField, "ASC"],
                [optionId, "ASC"],
            ],
        }),
        transaction,
    });

    const optionsByQuestion = new Map();

    for (const item of options) {
        const row = plain(item);
        const qid = Number(row[optionQuestionId]);

        if (!optionsByQuestion.has(qid)) {
            optionsByQuestion.set(qid, []);
        }

        optionsByQuestion.get(qid).push({
            id: row[optionId],
            label:
                row.opt_label ??
                row.option_label ??
                row.label ??
                "",
            text:
                row.opt_text ??
                row.option_text ??
                row.option_name ??
                row.text ??
                "",
            order_by: Number(
                (optionOrderField
                    ? row[optionOrderField]
                    : null) ??
                    row[optionId] ??
                    0
            ),
        });
    }

    const categoryField = findField(
        Questions,
        [
            "category_id",
            "feedback_category_id",
            "que_category_id",
        ]
    );

    let categoryMap = new Map();

    if (categoryField) {
        const categoryIdField = requireField(
            FeedbackCategory,
            ["id", "category_id"],
            "category ID"
        );

        const categoryNameField = requireField(
            FeedbackCategory,
            ["category_name", "name"],
            "category name"
        );

        const categoryIds = [
            ...new Set(
                orderedQuestions
                    .map((q) => q[categoryField])
                    .filter((id) => id != null)
                    .map(Number)
            ),
        ];

        if (categoryIds.length) {
            const categories =
                await FeedbackCategory.findAll({
                    where: {
                        [categoryIdField]: {
                            [Op.in]: categoryIds,
                        },
                    },
                    transaction,
                });

            categoryMap = new Map(
                categories.map((item) => {
                    const row = plain(item);

                    return [
                        String(row[categoryIdField]),
                        row[categoryNameField],
                    ];
                })
            );
        }
    }

    return orderedQuestions.map((question, index) => {
        const id = Number(question[questionId]);

        const categoryId = categoryField
            ? question[categoryField] ?? null
            : null;

        const orderedOptions = (
            optionsByQuestion.get(id) || []
        ).sort(
            (a, b) =>
                a.order_by - b.order_by ||
                Number(a.id) - Number(b.id)
        );

        return {
            id,
            category_id: categoryId,
            category_name:
                categoryId != null
                    ? categoryMap.get(String(categoryId)) || ""
                    : "",

            question_text:
                question.question_text ??
                question.que_text ??
                question.question ??
                question.title ??
                "",

            question_type:
                question.question_type ??
                question.que_type ??
                question.type ??
                "radio",

            is_compulsory: Boolean(
                question.is_compulsory ??
                    question.is_required ??
                    question.required ??
                    false
            ),

            min_selections: Number(
                question.min_selections ?? 0
            ),

            max_selections: Number(
                question.max_selections ?? 0
            ),

            order_by: questionOrderField
                ? question[questionOrderField]
                : id,

            serial_no: index + 1,
            options: orderedOptions,
        };
    });
};

const getSubmission = async (
    ctx,
    {
        formId,
        assignmentId,
        teacherId,
        transaction,
        lock = false,
    }
) => {
    const { Submissions } = ctx;

    const formField = requireField(
        Submissions,
        ["form_id"],
        "submission form ID"
    );

    const assignmentField = requireField(
        Submissions,
        ["setting_id", "assignment_id"],
        "submission assignment ID"
    );

    const teacherField = requireField(
        Submissions,
        ["teacher_id"],
        "submission teacher ID"
    );

    return Submissions.findOne({
        where: {
            [formField]: formId,
            [assignmentField]: assignmentId,
            [teacherField]: teacherId,
        },
        transaction,
        ...(lock && transaction
            ? { lock: transaction.LOCK.UPDATE }
            : {}),
    });
};

const getExistingAnswers = async (
    ctx,
    submissionId,
    transaction
) => {
    const { Answers, AnswerOptions } = ctx;

    const submissionField = requireField(
        Answers,
        ["submission_id"],
        "answer submission ID"
    );

    const questionField = requireField(
        Answers,
        ["question_id"],
        "answer question ID"
    );

    const answerIdField = requireField(
        Answers,
        ["id"],
        "answer ID"
    );

    const answers = await Answers.findAll({
        where: {
            [submissionField]: submissionId,
        },
        transaction,
    });

    const answerIds = answers.map(
        (item) => plain(item)[answerIdField]
    );

    let selectedOptions = [];

    if (answerIds.length) {
        const optionAnswerField = requireField(
            AnswerOptions,
            ["answer_id"],
            "answer-option answer ID"
        );

        selectedOptions =
            await AnswerOptions.findAll({
                where: {
                    [optionAnswerField]: {
                        [Op.in]: answerIds,
                    },
                },
                transaction,
            });
    }

    const selectedByAnswer = new Map();

    for (const item of selectedOptions) {
        const row = plain(item);
        const answerId = String(row.answer_id);

        if (!selectedByAnswer.has(answerId)) {
            selectedByAnswer.set(answerId, []);
        }

        selectedByAnswer.get(answerId).push(
            row.option_id ??
                row.feedback_option_id
        );
    }

    const result = {};

    for (const item of answers) {
        const row = plain(item);
        const questionId = String(
            row[questionField]
        );

        const selected =
            selectedByAnswer.get(
                String(row[answerIdField])
            ) || [];

        result[questionId] =
            selected.length > 0
                ? selected.map(String)
                : row.answer_text ?? "";
    }

    return result;
};
const saveAnswers = async (
    ctx,
    submission,
    questions,
    answersPayload,
    transaction
) => {
    const { Answers, AnswerOptions } = ctx;

    if (
        !answersPayload ||
        typeof answersPayload !== "object" ||
        Array.isArray(answersPayload)
    ) {
        throw badRequest(
            "Answers must be an object keyed by question ID."
        );
    }

    const submissionId = submission.id;

    const questionMap = new Map(
        questions.map((question) => [
            String(question.id),
            question,
        ])
    );

    const submissionField = requireField(
        Answers,
        ["submission_id"],
        "answer submission ID"
    );

    const questionField = requireField(
        Answers,
        ["question_id"],
        "answer question ID"
    );

    const answerTextField = findField(
        Answers,
        ["answer_text", "answer"]
    );

    const questionStatusField = findField(
        Answers,
        ["question_status"]
    );

    const optionAnswerField = requireField(
        AnswerOptions,
        ["answer_id"],
        "answer-option answer ID"
    );

    const optionValueField = requireField(
        AnswerOptions,
        ["option_id", "feedback_option_id"],
        "answer-option option ID"
    );

    const requestedQuestionIds = new Set(
        Object.keys(answersPayload).map(String)
    );

    const existingAnswers = await Answers.findAll({
        where: {
            [submissionField]: submissionId,
        },
        transaction,
    });

    // Clear existing answers omitted from the submitted payload.
    for (const item of existingAnswers) {
        const row = plain(item);
        const qid = String(row[questionField]);

        if (requestedQuestionIds.has(qid)) continue;

        const updates = {};

        if (answerTextField) {
            updates[answerTextField] = null;
        }

        if (questionStatusField) {
            updates[questionStatusField] = "Pending";
        }

        if (Object.keys(updates).length) {
            await item.update(updates, { transaction });
        }

        await AnswerOptions.destroy({
            where: {
                [optionAnswerField]: row.id,
            },
            transaction,
        });
    }

    for (const [questionId, rawValue] of Object.entries(
        answersPayload
    )) {
        const question = questionMap.get(
            String(questionId)
        );

        if (!question) {
            throw badRequest(
                `Question ${questionId} is not assigned to this feedback.`
            );
        }

        const isText = /text|textarea|descriptive|paragraph/i.test(
            String(question.question_type || "")
        );

        let values = [];

        if (!isText) {
            if (Array.isArray(rawValue)) {
                values = rawValue
                    .filter(
                        (value) =>
                            value !== null &&
                            value !== undefined &&
                            String(value).trim() !== ""
                    )
                    .map(String);
            } else if (
                rawValue !== null &&
                rawValue !== undefined &&
                String(rawValue).trim() !== ""
            ) {
                values = [String(rawValue)];
            }

            values = [...new Set(values)];

            // Validate options against THIS question only.
            const validOptionIds = new Set(
                (question.options || []).map(
                    (option) => String(option.id)
                )
            );

            for (const value of values) {
                if (!validOptionIds.has(value)) {
                    throw badRequest(
                        `Invalid option selected for question ${questionId}.`
                    );
                }
            }

            if (
                question.max_selections > 0 &&
                values.length > question.max_selections
            ) {
                throw badRequest(
                    `Too many options selected for question ${questionId}.`
                );
            }

            if (
                /radio|single/i.test(
                    String(question.question_type || "")
                ) &&
                values.length > 1
            ) {
                throw badRequest(
                    `Only one option can be selected for question ${questionId}.`
                );
            }

            if (
                values.length > 0 &&
                values.length < Number(question.min_selections || 0)
            ) {
                throw badRequest(
                    `Select at least ${question.min_selections} option(s) for question ${questionId}.`
                );
            }
        }

        const answerText = isText
            ? String(rawValue ?? "")
            : null;

        const hasAnswer = isText
            ? answerText.trim() !== ""
            : values.length > 0;

        const [answer] = await Answers.findOrCreate({
            where: {
                [submissionField]: submissionId,
                [questionField]: question.id,
            },
            defaults: {
                [submissionField]: submissionId,
                [questionField]: question.id,
                ...(answerTextField && {
                    [answerTextField]: answerText,
                }),
                ...(questionStatusField && {
                    [questionStatusField]: hasAnswer
                        ? "Marked"
                        : "Pending",
                }),
            },
            transaction,
        });

        const updates = {};

        if (answerTextField) {
            updates[answerTextField] = answerText;
        }

        if (questionStatusField) {
            updates[questionStatusField] = hasAnswer
                ? "Marked"
                : "Pending";
        }

        if (Object.keys(updates).length) {
            await answer.update(updates, { transaction });
        }

        // Replace all previous option selections.
        await AnswerOptions.destroy({
            where: {
                [optionAnswerField]: answer.id,
            },
            transaction,
        });

        if (!isText && values.length) {
            await AnswerOptions.bulkCreate(
                values.map((optionId) => ({
                    [optionAnswerField]: answer.id,
                    [optionValueField]: optionId,
                })),
                { transaction }
            );
        }
    }
};

const getDeadline = (form, submission) => {
    const candidates = [];

    if (form.end_at) {
        candidates.push(toDate(form.end_at));
    }

    const duration = Number(
        form.duration_minutes ??
            form.time_limit_minutes ??
            0
    );

    if (duration > 0 && submission?.started_at) {
        const startedAt = toDate(
            submission.started_at
        );

        if (startedAt) {
            candidates.push(
                new Date(
                    startedAt.getTime() +
                        duration * 60 * 1000
                )
            );
        }
    }

    const valid = candidates.filter(
        (date) =>
            date instanceof Date &&
            Number.isFinite(date.getTime())
    );

    if (!valid.length) return null;

    return new Date(
        Math.min(
            ...valid.map((date) => date.getTime())
        )
    );
};

const getRemainingSeconds = (deadline) => {
    if (!deadline) return null;

    return Math.max(
        0,
        Math.floor(
            (deadline.getTime() - Date.now()) / 1000
        )
    );
};

const checkOpenForStart = (form) => {
    if (
        String(form.status || "").toLowerCase() !==
        "published"
    ) {
        throw badRequest(
            "This feedback form is not published.",
            403
        );
    }

    const now = Date.now();
    const startAt = toDate(form.start_at);
    const endAt = toDate(form.end_at);

    if (startAt && now < startAt.getTime()) {
        throw badRequest(
            "Feedback has not started yet.",
            403
        );
    }

    if (endAt && now >= endAt.getTime()) {
        throw badRequest(
            "The feedback deadline has passed.",
            403
        );
    }
};

const finalizeSubmission = async (
    ctx,
    submission,
    questions,
    transaction
) => {
    const {
        Answers,
        AnswerOptions,
        Submissions,
    } = ctx;

    const submissionStatusField = requireField(
        Submissions,
        ["submission_status", "status"],
        "submission status"
    );

    const submittedAtField = findField(
        Submissions,
        ["submitted_at"]
    );

    const answerSubmissionField = requireField(
        Answers,
        ["submission_id"],
        "answer submission ID"
    );

    const answerQuestionField = requireField(
        Answers,
        ["question_id"],
        "answer question ID"
    );

    const answerTextField = findField(
        Answers,
        ["answer_text", "answer"]
    );

    const answerStatusField = findField(
        Answers,
        ["question_status"]
    );

    const optionAnswerField = requireField(
        AnswerOptions,
        ["answer_id"],
        "answer-option answer ID"
    );

    for (const question of questions) {
        const [answer] = await Answers.findOrCreate({
            where: {
                [answerSubmissionField]: submission.id,
                [answerQuestionField]: question.id,
            },
            defaults: {
                [answerSubmissionField]: submission.id,
                [answerQuestionField]: question.id,
                ...(answerTextField && {
                    [answerTextField]: null,
                }),
                ...(answerStatusField && {
                    [answerStatusField]: "Pending",
                }),
            },
            transaction,
        });

        const answerData = plain(answer);

        const hasText = String(
            answerTextField
                ? answerData[answerTextField] ?? ""
                : ""
        ).trim().length > 0;

        const selectedOptionCount =
            await AnswerOptions.count({
                where: {
                    [optionAnswerField]: answer.id,
                },
                transaction,
            });

        const attended =
            hasText || selectedOptionCount > 0;

        if (answerStatusField) {
            await answer.update(
                {
                    [answerStatusField]: attended
                        ? "Marked"
                        : "Pending",
                },
                { transaction }
            );
        }
    }

    await submission.update(
        {
            [submissionStatusField]: "submitted",
            ...(submittedAtField && {
                [submittedAtField]: new Date(),
            }),
        },
        { transaction }
    );

    return submission;
};

const buildResponse = async (
    ctx,
    form,
    assignment,
    submission,
    transaction
) => {
    const questions = await loadQuestions(
        ctx,
        assignment,
        transaction
    );

    const savedAnswers = await getExistingAnswers(
        ctx,
        submission.id,
        transaction
    );

    const assignmentData = plain(assignment);
    const formData = plain(form);
    const submissionData = plain(submission);

    let teacherName = "";
    let subjectName =
        assignmentData.subject_name || "";

    if (
        assignmentData.teacher_id &&
        ctx.Teacher
    ) {
        const teacher = await ctx.Teacher.findByPk(
            assignmentData.teacher_id,
            {
                attributes: [
                    "first_name",
                    "father_name",
                    "last_name",
                ],
                transaction,
            }
        );

        if (teacher) {
            const teacherData = plain(teacher);

            teacherName = [
                teacherData.first_name,
                teacherData.father_name,
                teacherData.last_name,
            ]
                .filter(
                    (value) =>
                        value != null &&
                        String(value).trim() !== ""
                )
                .map((value) => String(value).trim())
                .join(" ");
        }
    }

    if (
        assignmentData.subject_id &&
        ctx.Subject
    ) {
        const subject = await ctx.Subject.findByPk(
            assignmentData.subject_id,
            {
                attributes: ["subject_name"],
                transaction,
            }
        );

        if (subject) {
            subjectName =
                plain(subject).subject_name ||
                subjectName;
        }
    }

    const deadline = getDeadline(
        formData,
        submissionData
    );

    const remainingSeconds =
        getRemainingSeconds(deadline);

    return {
        form: {
            id: formData.id,
            feedback_name: formData.feedback_name,
            description: formData.description,
            feedback_type: formData.feedback_type,
            start_at: formatDatabaseDateTime(
                formData.start_at
            ),
            end_at: formatDatabaseDateTime(
                formData.end_at
            ),
            status: formData.status,
        },

        assignment: {
            ...assignmentData,
            teacher_name: teacherName,
            subject_name: subjectName,
        },

        teacher_name: teacherName,
        subject_name: subjectName,

        submission: submissionData,

        questions: questions.map(
            (question, index) => {
                const answer =
                    savedAnswers[String(question.id)];

                const attended = Array.isArray(answer)
                    ? answer.length > 0
                    : String(answer ?? "").trim() !== "";

                return {
                    ...question,
                    serial_no: index + 1,
                    attended,
                };
            }
        ),

        answers: savedAnswers,

        deadline_at: deadline
            ? deadline.toISOString()
            : null,

        remaining_seconds: remainingSeconds,
        is_expired: remainingSeconds === 0,

        is_submitted:
            String(
                submissionData.submission_status
            ).toLowerCase() === "submitted",
    };
};

export const getTeacherFeedbackList = async (
    req,
    res
) => {
    try {
        const teacherId = getTeacherId(req);

        if (!teacherId) {
            throw badRequest(
                "Teacher login is required.",
                401
            );
        }

        const ctx = await getModels(req);

        const assignments =
            await ctx.Assignments.findAll({
                where: {
                    teacher_id: teacherId,
                },
                raw: true,
            });

        if (!assignments.length) {
            return res.json({
                success: true,
                data: [],
                total: 0,
                server_time: getISTDateTime(),
                timezone: TIME_ZONE,
                utc_offset: "+05:30",
            });
        }

        const formIds = [
            ...new Set(
                assignments
                    .map((item) => Number(item.form_id))
                    .filter(
                        (id) =>
                            Number.isInteger(id) && id > 0
                    )
            ),
        ];

        if (!formIds.length) {
            return res.json({
                success: true,
                data: [],
                total: 0,
            });
        }

        const forms =
            await ctx.FeedbackForms.findAll({
                where: {
                    id: { [Op.in]: formIds },
                    feedback_type: "Teacher",
                    status: "published",
                },
                raw: true,
            });

        const formMap = new Map(
            forms.map((form) => [
                String(form.id),
                form,
            ])
        );

        const validAssignments = assignments.filter(
            (assignment) =>
                formMap.has(
                    String(assignment.form_id)
                )
        );

        const validAssignmentIds =
            validAssignments.map(
                (item) => Number(item.id)
            );

        const validFormIds = [
            ...new Set(
                validAssignments.map(
                    (item) => Number(item.form_id)
                )
            ),
        ];

        let submittedSet = new Set();

        if (
            validAssignmentIds.length &&
            validFormIds.length
        ) {
            const submittedRows =
                await ctx.Submissions.findAll({
                    attributes: [
                        "form_id",
                        "setting_id",
                    ],
                    where: {
                        teacher_id: teacherId,
                        form_id: {
                            [Op.in]: validFormIds,
                        },
                        setting_id: {
                            [Op.in]: validAssignmentIds,
                        },
                        submission_status: "submitted",
                    },
                    raw: true,
                });

            submittedSet = new Set(
                submittedRows.map(
                    (item) =>
                        `${item.form_id}_${item.setting_id}`
                )
            );
        }

        const subjectIds = [
            ...new Set(
                validAssignments
                    .map((item) => item.subject_id)
                    .filter((id) => id != null)
                    .map(String)
            ),
        ];

        let subjectMap = new Map();

        if (subjectIds.length) {
            const subjects =
                await ctx.Subject.findAll({
                    where: {
                        id: {
                            [Op.in]: subjectIds,
                        },
                    },
                    raw: true,
                });

            subjectMap = new Map(
                subjects.map((subject) => [
                    String(subject.id),
                    subject.subject_name || "",
                ])
            );
        }

        const teacherIds = [
            ...new Set(
                validAssignments
                    .map((item) => item.teacher_id)
                    .filter((id) => id != null)
                    .map(String)
            ),
        ];

        let teacherMap = new Map();

        if (teacherIds.length) {
            const teachers =
                await ctx.Teacher.findAll({
                    where: {
                        id: {
                            [Op.in]: teacherIds,
                        },
                    },
                    raw: true,
                });

            teacherMap = new Map(
                teachers.map((teacher) => [
                    String(teacher.id),
                    [
                        teacher.first_name,
                        teacher.father_name,
                        teacher.last_name,
                    ]
                        .filter(
                            (value) =>
                                value != null &&
                                String(value).trim() !== ""
                        )
                        .map((value) => String(value).trim())
                        .join(" "),
                ])
            );
        }

        const now = Date.now();

        const data = validAssignments
            .map((assignment) => {
                const form = formMap.get(
                    String(assignment.form_id)
                );

                if (!form) return null;

                const startTimestamp =
                    parseFeedbackDateTime(
                        form.start_at
                    );

                const endTimestamp =
                    parseFeedbackDateTime(
                        form.end_at
                    );

                let status = "unavailable";

                if (
                    Number.isFinite(startTimestamp) &&
                    Number.isFinite(endTimestamp) &&
                    endTimestamp > startTimestamp
                ) {
                    if (now < startTimestamp) {
                        status = "upcoming";
                    } else if (now <= endTimestamp) {
                        status = "live";
                    } else {
                        status = "expired";
                    }
                }

                const submitted = submittedSet.has(
                    `${assignment.form_id}_${assignment.id}`
                );

                return {
                    assignment_id: assignment.id,
                    form_id: form.id,
                    feedback_name:
                        form.feedback_name ||
                        "Feedback Form",
                    description: form.description || "",
                    feedback_type: form.feedback_type,

                    subject_id: assignment.subject_id,
                    subject_name:
                        subjectMap.get(
                            String(assignment.subject_id)
                        ) || "",

                    teacher_id: assignment.teacher_id,
                    teacher_name:
                        teacherMap.get(
                            String(assignment.teacher_id)
                        ) || "",

                    class_id: assignment.class_id,
                    division_id: assignment.division_id,
                    question_ids:
                        assignment.question_ids,

                    start_at: formatDatabaseDateTime(
                        form.start_at
                    ),

                    end_at: formatDatabaseDateTime(
                        form.end_at
                    ),

                    status,
                    submitted,
                    can_start:
                        status === "live" && !submitted,
                };
            })
            .filter(Boolean)
            .sort((a, b) => {
                const order = {
                    live: 1,
                    upcoming: 2,
                    completed: 3,
                    expired: 4,
                    unavailable: 5,
                };

                const statusA = a.submitted
                    ? "completed"
                    : a.status;

                const statusB = b.submitted
                    ? "completed"
                    : b.status;

                return (
                    (order[statusA] ?? 5) -
                        (order[statusB] ?? 5) ||
                    (
                        parseFeedbackDateTime(
                            a.start_at
                        ) -
                        parseFeedbackDateTime(
                            b.start_at
                        )
                    )
                );
            });

        return res.json({
            success: true,
            data,
            total: data.length,
            server_time: getISTDateTime(),
            server_time_iso: new Date().toISOString(),
            timezone: TIME_ZONE,
            utc_offset: "+05:30",
        });
    } catch (error) {
        return sendError(res, error);
    }
};

export const getTeacherFeedbackAttempt = async (
    req,
    res
) => {
    try {
        const teacherId = getTeacherId(req);

        if (!teacherId) {
            throw badRequest(
                "Teacher login is required.",
                401
            );
        }

        const ctx = await getModels(req);

        const formId = Number(req.params.formId);
        const assignmentId = Number(
            req.params.assignmentId
        );

        if (
            !Number.isInteger(formId) ||
            !Number.isInteger(assignmentId)
        ) {
            throw badRequest(
                "Invalid feedback form or assignment ID."
            );
        }

        const form =
            await ctx.FeedbackForms.findByPk(formId);

        ensureTeacherForm(form);

        const assignment =
            await getTeacherAssignment(
                ctx.Assignments,
                formId,
                assignmentId,
                teacherId
            );

        let submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            teacherId,
        });

        if (!submission) {
            throw badRequest(
                "Start the feedback attempt first.",
                404
            );
        }

        let data = await buildResponse(
            ctx,
            form,
            assignment,
            submission
        );

        if (
            !data.is_submitted &&
            data.is_expired
        ) {
            const transaction =
                await ctx.sequelize.transaction();

            try {
                const lockedSubmission =
                    await getSubmission(ctx, {
                        formId,
                        assignmentId,
                        teacherId,
                        transaction,
                        lock: true,
                    });

                if (
                    lockedSubmission &&
                    String(
                        plain(lockedSubmission)
                            .submission_status
                    ).toLowerCase() !== "submitted"
                ) {
                    const questions =
                        await loadQuestions(
                            ctx,
                            assignment,
                            transaction
                        );

                    await finalizeSubmission(
                        ctx,
                        lockedSubmission,
                        questions,
                        transaction
                    );
                }

                await transaction.commit();
            } catch (error) {
                if (!transaction.finished) {
                    await transaction.rollback();
                }

                throw error;
            }

            submission = await getSubmission(ctx, {
                formId,
                assignmentId,
                teacherId,
            });

            data = await buildResponse(
                ctx,
                form,
                assignment,
                submission
            );

            return res.json({
                success: true,
                message:
                    "Feedback deadline expired. Attempt finalized.",
                data,
            });
        }

        return res.json({
            success: true,
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};

export const startTeacherFeedbackAttempt = async (
    req,
    res
) => {
    let transaction;

    try {
        const teacherId = getTeacherId(req);

        if (!teacherId) {
            throw badRequest(
                "Teacher login is required.",
                401
            );
        }

        const ctx = await getModels(req);

        const formId = Number(req.params.formId);
        const assignmentId = Number(
            req.params.assignmentId
        );

        if (
            !Number.isInteger(formId) ||
            !Number.isInteger(assignmentId)
        ) {
            throw badRequest(
                "Invalid feedback form or assignment ID."
            );
        }

        transaction =
            await ctx.sequelize.transaction();

        const form =
            await ctx.FeedbackForms.findByPk(
                formId,
                {
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                }
            );

        ensureTeacherForm(form);
        checkOpenForStart(plain(form));

        const assignment =
            await getTeacherAssignment(
                ctx.Assignments,
                formId,
                assignmentId,
                teacherId,
                transaction
            );

        let submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            teacherId,
            transaction,
            lock: true,
        });

        if (
            submission &&
            String(
                plain(submission).submission_status
            ).toLowerCase() === "submitted"
        ) {
            throw badRequest(
                "This feedback has already been submitted.",
                409
            );
        }

        if (!submission) {
            // First attempt: create a new submission.
            const values = {
                form_id: formId,
                setting_id: assignmentId,
                teacher_id: teacherId,
                submission_status: "in_progress",
                started_at: new Date(),
            };

            // Do not set student_id for teacher submissions.
            if (findField(ctx.Submissions, ["student_id"])) {
                values.student_id = null;
            }

            submission = await ctx.Submissions.create(
                values,
                { transaction }
            );
        } else {
            // Existing attempt: update started_at when Start Exam is clicked.
            await submission.update(
                {
                    started_at: new Date(),
                },
                { transaction }
            );
        }

        const deadline = getDeadline(
            plain(form),
            plain(submission)
        );

        if (
            deadline &&
            Date.now() >= deadline.getTime()
        ) {
            const questions = await loadQuestions(
                ctx,
                assignment,
                transaction
            );

            await finalizeSubmission(
                ctx,
                submission,
                questions,
                transaction
            );

            await transaction.commit();
            transaction = null;

            return res.status(200).json({
                success: true,
                message:
                    "Deadline has passed. Feedback was finalized.",
                data: await buildResponse(
                    ctx,
                    form,
                    assignment,
                    submission
                ),
            });
        }

        const data = await buildResponse(
            ctx,
            form,
            assignment,
            submission,
            transaction
        );

        await transaction.commit();
        transaction = null;

        return res.json({
            success: true,
            message: "Feedback attempt started.",
            data,
        });
    } catch (error) {
        if (transaction && !transaction.finished) {
            await transaction.rollback();
        }

        return sendError(res, error);
    }
};

export const saveTeacherFeedbackDraft = async (
    req,
    res
) => {
    let transaction;

    try {
        const teacherId = getTeacherId(req);

        if (!teacherId) {
            throw badRequest(
                "Teacher login is required.",
                401
            );
        }

        const ctx = await getModels(req);

        const formId = Number(req.params.formId);
        const assignmentId = Number(
            req.params.assignmentId
        );

        transaction =
            await ctx.sequelize.transaction();

        const form =
            await ctx.FeedbackForms.findByPk(
                formId,
                { transaction }
            );

        ensureTeacherForm(form);

        const assignment =
            await getTeacherAssignment(
                ctx.Assignments,
                formId,
                assignmentId,
                teacherId,
                transaction
            );

        const submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            teacherId,
            transaction,
            lock: true,
        });

        if (!submission) {
            throw badRequest(
                "Start the feedback attempt first.",
                404
            );
        }

        if (
            String(
                plain(submission).submission_status
            ).toLowerCase() === "submitted"
        ) {
            throw badRequest(
                "Submitted feedback cannot be changed.",
                409
            );
        }

        const questions = await loadQuestions(
            ctx,
            assignment,
            transaction
        );

        const deadline = getDeadline(
            plain(form),
            plain(submission)
        );

        if (
            deadline &&
            Date.now() >= deadline.getTime()
        ) {
            await finalizeSubmission(
                ctx,
                submission,
                questions,
                transaction
            );

            await transaction.commit();
            transaction = null;

            return res.status(200).json({
                success: true,
                auto_submitted: true,
                message:
                    "Time expired. Feedback has been finalized.",
            });
        }

        await saveAnswers(
            ctx,
            submission,
            questions,
            req.body?.answers || {},
            transaction
        );

        await transaction.commit();
        transaction = null;

        return res.json({
            success: true,
            message: "Feedback answers saved.",
            saved_at: new Date().toISOString(),
        });
    } catch (error) {
        if (transaction && !transaction.finished) {
            await transaction.rollback();
        }

        return sendError(res, error);
    }
};
const submitTeacherFeedback = async (
    req,
    res,
    autoSubmit = false
) => {
    let transaction;

    try {
        const teacherId = getTeacherId(req);

        if (!teacherId) {
            throw badRequest(
                "Teacher login is required.",
                401
            );
        }

        const ctx = await getModels(req);

        const formId = Number(req.params.formId);
        const assignmentId = Number(
            req.params.assignmentId
        );

        transaction =
            await ctx.sequelize.transaction();

        const form =
            await ctx.FeedbackForms.findByPk(
                formId,
                { transaction }
            );

        ensureTeacherForm(form);

        const assignment =
            await getTeacherAssignment(
                ctx.Assignments,
                formId,
                assignmentId,
                teacherId,
                transaction
            );

        const submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            teacherId,
            transaction,
            lock: true,
        });

        if (!submission) {
            throw badRequest(
                "Feedback attempt not found.",
                404
            );
        }

        if (
            String(
                plain(submission).submission_status
            ).toLowerCase() === "submitted"
        ) {
            await transaction.commit();
            transaction = null;

            return res.json({
                success: true,
                message:
                    "Feedback has already been submitted.",
                already_submitted: true,
            });
        }

        const questions = await loadQuestions(
            ctx,
            assignment,
            transaction
        );

        const deadline = getDeadline(
            plain(form),
            plain(submission)
        );

        const expired =
            deadline &&
            Date.now() >= deadline.getTime();

        const finalAutoSubmit =
            autoSubmit || Boolean(expired);

        // Save any final answers supplied with the request.
        if (req.body?.answers) {
            await saveAnswers(
                ctx,
                submission,
                questions,
                req.body.answers,
                transaction
            );
        }

        if (!finalAutoSubmit) {
            const savedAnswers =
                await getExistingAnswers(
                    ctx,
                    submission.id,
                    transaction
                );

            const missing = questions.filter(
                (question) => {
                    if (!question.is_compulsory) {
                        return false;
                    }

                    const answer =
                        savedAnswers[
                            String(question.id)
                        ];

                    return Array.isArray(answer)
                        ? answer.length === 0
                        : String(
                              answer ?? ""
                          ).trim() === "";
                }
            );

            if (missing.length) {
                throw badRequest(
                    "Please answer all compulsory questions before submitting.",
                    422
                );
            }
        }

        await finalizeSubmission(
            ctx,
            submission,
            questions,
            transaction
        );

        await transaction.commit();
        transaction = null;

        return res.json({
            success: true,
            auto_submitted: finalAutoSubmit,
            message: finalAutoSubmit
                ? "Time expired. Feedback automatically submitted."
                : "Feedback submitted successfully.",
            submitted_at: new Date().toISOString(),
        });
    } catch (error) {
        if (transaction && !transaction.finished) {
            await transaction.rollback();
        }

        return sendError(res, error);
    }
};

export const manuallySubmitTeacherFeedback = (
    req,
    res
) => submitTeacherFeedback(req, res, false);

export const autoSubmitTeacherFeedback = (
    req,
    res
) => submitTeacherFeedback(req, res, true);

export const getTeacherFeedbackStatus = async (
    req,
    res
) => {
    try {
        const teacherId = getTeacherId(req);

        if (!teacherId) {
            throw badRequest(
                "Teacher login is required.",
                401
            );
        }

        const ctx = await getModels(req);

        const formId = Number(req.params.formId);
        const assignmentId = Number(
            req.params.assignmentId
        );

        const form =
            await ctx.FeedbackForms.findByPk(formId);

        ensureTeacherForm(form);

        await getTeacherAssignment(
            ctx.Assignments,
            formId,
            assignmentId,
            teacherId
        );

        const submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            teacherId,
        });

        if (!submission) {
            return res.json({
                success: true,
                started: false,
                submitted: false,
                remaining_seconds: null,
            });
        }

        const submissionData = plain(submission);

        const deadline = getDeadline(
            plain(form),
            submissionData
        );

        const remainingSeconds =
            getRemainingSeconds(deadline);

        const submitted =
            String(
                submissionData.submission_status
            ).toLowerCase() === "submitted";

        return res.json({
            success: true,
            started: true,
            submitted,
            submission_id: submissionData.id,
            started_at: submissionData.started_at,
            submitted_at:
                submissionData.submitted_at ?? null,
            deadline_at: deadline
                ? deadline.toISOString()
                : null,
            remaining_seconds: remainingSeconds,
            is_expired: remainingSeconds === 0,
        });
    } catch (error) {
        return sendError(res, error);
    }
};