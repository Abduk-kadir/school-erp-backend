
import { Op } from "sequelize";
import { getDB } from "../../config/db.js";
import { initModels } from "../../models/index.js";
import { getAllSubjectIds } from "../../services/student/DashboardService.js";
import { getAcademicYearId } from "../../utils/academicYear.js";

const TIME_ZONE = "Asia/Kolkata";

const formatIST = (date) => {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
    }).format(date).replace(",", "");
};
const getISTDateTime = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
};

// Convert a database date/time to a timestamp for comparison.
// MySQL DATETIME strings without a timezone are treated as IST.
// Strings containing Z or an explicit UTC offset retain their timezone.
const parseFeedbackDateTime = (value) => {
    if (value === null || value === undefined || value === "") {
        return NaN;
    }

    if (value instanceof Date) {
        return value.getTime();
    }

    if (typeof value === "number") {
        return value;
    }

    const input = String(value).trim();

    if (!input) {
        return NaN;
    }

    // Explicit timezone: parse as an absolute instant.
    if (/(Z|[+-]\d{2}:?\d{2})$/i.test(input)) {
        return Date.parse(input);
    }

    // MySQL DATETIME: "YYYY-MM-DD HH:mm:ss"
    // Treat timezone-free date/time strings as Indian local time.
    const normalized = input.replace(" ", "T");

    return Date.parse(`${normalized}+05:30`);
};

export const getStudentFeedbackList = async (req, res) => {
    try {
        const session = req.session?.user;
        const student = session?.user;

        if (session?.type !== "student" || !student?.student_id) {
            return res.status(401).json({
                success: false,
                message: "Student login required."
            });
        }

        const studentId = student.student_id;
        const registerId = student.regi_id;
        const classId = student.class_id;
        const divisionId = student.division;

        const academicYearId =
            student.academic_year_id ||
            session?.academic_year ||
            getAcademicYearId(req);

        if (!academicYearId) {
            return res.status(400).json({
                success: false,
                message: "Academic year not found in session."
            });
        }

        if (!classId) {
            return res.status(400).json({
                success: false,
                message: "Student class not found."
            });
        }

        const sequelize = await getDB(academicYearId);
        const models = initModels(sequelize);

        const Assignment = models.FeedbackQueAssignmentSettings;
        const FeedbackForm = models.FeedbackForms;
        const Subject = models.Subject;
        const Teacher = models.Users;
        const Submission = models.FeedbackSubmissions;

        if (!Assignment || !FeedbackForm) {
            throw new Error(
                "Feedback assignment or feedback form model is not registered in initModels()."
            );
        }

        // Get subjects belonging to this student.
        const subjectIds = await getAllSubjectIds(
            sequelize,
            studentId,
            registerId,
            [classId]
        );

        const eligibleSubjectIds = new Set(
            (subjectIds || [])
                .map(id => String(id).trim())
                .filter(Boolean)
        );

        // Get assignments for the student's class and division.
        const assignments = await Assignment.findAll({
            where: {
                class_id: classId,
                [Op.or]: [
                    { division_id: divisionId },
                    { division_id: null }
                ]
            },
            raw: true
        });

        if (!assignments.length) {
            return res.json({
                success: true,
                data: [],
                total: 0,
                message: "No feedback assignments found."
            });
        }

        // Only keep assignments belonging to the student's subjects.
        const subjectMatched = assignments.filter(item => {
            const subjectId = String(item.subject_id ?? "").trim();

            return (
                subjectId !== "" &&
                eligibleSubjectIds.has(subjectId)
            );
        });

        // Group assignments by form and subject.
        const grouped = new Map();

        for (const assignment of subjectMatched) {
            const key = [
                assignment.form_id,
                assignment.subject_id
            ].join("_");

            if (!grouped.has(key)) {
                grouped.set(key, []);
            }

            grouped.get(key).push(assignment);
        }

        // Prefer division-specific assignments over general assignments.
        const selectedAssignments = [];

        for (const group of grouped.values()) {
            const divisionAssignments = group.filter(
                item =>
                    item.division_id != null &&
                    String(item.division_id) === String(divisionId)
            );

            const fallbackAssignments = group.filter(
                item => item.division_id == null
            );

            if (divisionAssignments.length) {
                selectedAssignments.push(...divisionAssignments);
            } else {
                selectedAssignments.push(...fallbackAssignments);
            }
        }

        if (!selectedAssignments.length) {
            return res.json({
                success: true,
                data: [],
                total: 0,
                message:
                    "No feedback assignments match this student's subjects and division."
            });
        }

        // Get unique assignment IDs.
        const assignmentIds = [
            ...new Set(
                selectedAssignments
                    .map(item => Number(item.id))
                    .filter(Number.isFinite)
            )
        ];

        // Get unique feedback form IDs BEFORE querying submissions.
        const formIds = [
            ...new Set(
                selectedAssignments
                    .map(item => Number(item.form_id))
                    .filter(Number.isFinite)
            )
        ];

        // Get already-submitted assignments for this student.
        const submittedAssignments = Submission
            ? await Submission.findAll({
                attributes: ["form_id", "setting_id"],
                where: {
                    student_id: studentId,
                    form_id: {
                        [Op.in]: formIds
                    },
                    setting_id: {
                        [Op.in]: assignmentIds
                    },
                    submission_status: "submitted"
                },
                raw: true
            })
            : [];

        const submittedSet = new Set(
            submittedAssignments.map(item =>
                `${item.form_id}_${item.setting_id}`
            )
        );

        // Get published feedback forms.
        const forms = await FeedbackForm.findAll({
            where: {
                id: {
                    [Op.in]: formIds
                },
                feedback_type: {
                    [Op.in]: ["Student", "Parent"]
                }
            },
            raw: true
        });

        const formMap = new Map(
            forms.map(form => [
                String(form.id),
                form
            ])
        );

        // Get subject names.
        const assignedSubjectIds = [
            ...new Set(
                selectedAssignments
                    .map(item => item.subject_id)
                    .filter(id => id != null)
                    .map(String)
            )
        ];

        let subjectMap = new Map();

        if (Subject && assignedSubjectIds.length) {
            const subjects = await Subject.findAll({
                where: {
                    id: {
                        [Op.in]: assignedSubjectIds
                    }
                },
                raw: true
            });

            subjectMap = new Map(
                subjects.map(subject => [
                    String(subject.id),
                    subject.subject_name
                ])
            );
        }

        // Get teacher names.
        const teacherIds = [
            ...new Set(
                selectedAssignments
                    .map(item => item.teacher_id)
                    .filter(id => id != null)
                    .map(String)
            )
        ];

        let teacherMap = new Map();

        if (Teacher && teacherIds.length) {
            const teachers = await Teacher.findAll({
                where: {
                    id: {
                        [Op.in]: teacherIds
                    }
                },
                raw: true
            });

            teacherMap = new Map(
                teachers.map(teacher => [
                    String(teacher.id),
                    [
                        teacher.first_name,
                        teacher.father_name,
                        teacher.last_name
                    ]
                        .filter(
                            value =>
                                value != null &&
                                String(value).trim() !== ""
                        )
                        .map(value => String(value).trim())
                        .join(" ")
                ])
            );
        }

        // Capture the current time once.
        const now = new Date();
        const currentDateTimeIST = getISTDateTime();

        const data = selectedAssignments
            .map(assignment => {
                const form = formMap.get(
                    String(assignment.form_id)
                );

                if (!form) {
                    return null;
                }

                // Only published forms should be displayed.
                if (
                    form.status &&
                    String(form.status).toLowerCase() !== "published"
                ) {
                    return null;
                }

                const startDateTime = form.start_at
                    ? String(form.start_at).slice(0, 19)
                    : "";

                const endDateTime = form.end_at
                    ? String(form.end_at).slice(0, 19)
                    : "";

                let feedbackStatus = "unavailable";

                if (
                    startDateTime &&
                    endDateTime &&
                    endDateTime > startDateTime
                ) {
                    if (currentDateTimeIST < startDateTime) {
                        feedbackStatus = "upcoming";
                    } else if (currentDateTimeIST <= endDateTime) {
                        feedbackStatus = "live";
                    } else {
                        feedbackStatus = "expired";
                    }
                }

                // Check submission status for THIS assignment.
                const isSubmitted = submittedSet.has(
                    `${assignment.form_id}_${assignment.id}`
                );

                return {
                    assignment_id: assignment.id,
                    form_id: form.id,
                    feedback_name: form.feedback_name,
                    description: form.description || "",
                    feedback_type: form.feedback_type,

                    subject_name:
                        subjectMap.get(
                            String(assignment.subject_id)
                        ) || "",

                    teacher_name:
                        teacherMap.get(
                            String(assignment.teacher_id)
                        ) || "",

                    start_at: startDateTime,
                    end_at: endDateTime,

                    class_id: assignment.class_id,
                    division_id: assignment.division_id,
                    subject_id: assignment.subject_id,
                    teacher_id: assignment.teacher_id,
                    question_ids: assignment.question_ids,

                    status: feedbackStatus,
                    submitted: isSubmitted,
                    can_start:
                        feedbackStatus === "live" && !isSubmitted
                };
            })
            .filter(Boolean)
            .sort((a, b) => {
                const order = {
                    live: 1,
                    upcoming: 2,
                    expired: 3,
                    unavailable: 4
                };

                return (
                    order[a.status] - order[b.status] ||
                    (
                        parseFeedbackDateTime(a.start_at) -
                        parseFeedbackDateTime(b.start_at)
                    )
                );
            });

        return res.json({
            success: true,
            data,
            total: data.length,
            server_time: currentDateTimeIST,
            server_time_iso: now.toISOString(),
            timezone: TIME_ZONE,
            utc_offset: "+05:30"
        });
    } catch (error) {
        console.error("getStudentFeedbackList error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch student feedback list.",
            error:
                process.env.NODE_ENV === "development"
                    ? error.message
                    : undefined
        });
    }
};

const getStudentId = (req) =>
    req.session?.user?.user?.student_id ??
    req.session?.user?.student_id ??
    req.user?.student_id ??
    req.session?.user?.user_id ??
    req.user?.user_id ??
    null;

const getModels = async (req) => {
    const academicYearId = getAcademicYearId(req);

    if (!academicYearId) {
        const error = new Error("Academic year not found in session.");
        error.status = 400;
        throw error;
    }

    const sequelize = await getDB(academicYearId);
    const models = await initModels(sequelize);

    const pick = (...names) => {
        for (const name of names) {
            if (models[name]) return models[name];
        }

        const error = new Error(
            `Required Sequelize model not registered. Tried: ${names.join(", ")}`
        );
        error.status = 500;
        throw error;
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
        FeedbackCategory: pick("FeedbackCategory", "FeedbackCategories"),
    };
};

const sendError = (res, error) => {
    console.error("Student feedback API:", error);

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

const badRequest = (message, status = 400) => {
    const error = new Error(message);
    error.status = status;
    return error;
};

const attributes = (Model) => Object.keys(Model.rawAttributes || {});

const findField = (Model, candidates) =>
    candidates.find((field) => attributes(Model).includes(field));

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

const toDate = (value) => {
    if (!value) return null;

    // MySQL DATETIME without timezone: interpret as local server time.
    if (
        typeof value === "string" &&
        /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(value)
    ) {
        return new Date(value.replace(" ", "T"));
    }

    return new Date(value);
};

const parseQuestionIds = (value) => {
    if (Array.isArray(value)) {
        return value.map(Number).filter(Number.isInteger);
    }

    return String(value || "")
        .split(",")
        .map((id) => Number(id.trim()))
        .filter((id) => Number.isInteger(id) && id > 0);
};

const getDeadline = (form, submission) => {
    const candidates = [];

    // Overall feedback form closing time.
    if (form.end_at) candidates.push(toDate(form.end_at));

    // Optional duration fields, if your form model has one.
    const duration =
        Number(form.duration_minutes ?? form.time_limit_minutes ?? 0);

    if (duration > 0 && submission?.started_at) {
        candidates.push(
            new Date(
                toDate(submission.started_at).getTime() +
                    duration * 60 * 1000
            )
        );
    }

    const valid = candidates.filter(
        (date) => date instanceof Date && !Number.isNaN(date.getTime())
    );

    if (!valid.length) return null;

    // The earliest applicable deadline wins.
    return new Date(Math.min(...valid.map((date) => date.getTime())));
};

const getRemainingSeconds = (deadline) => {
    if (!deadline) return null;

    return Math.max(
        0,
        Math.floor((deadline.getTime() - Date.now()) / 1000)
    );
};

const getAssignment = async (
    AssignmentModel,
    formId,
    assignmentId,
    transaction
) => {
    const idField = requireField(
        AssignmentModel,
        ["id", "assignment_id", "setting_id"],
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
        throw badRequest("Feedback assignment not found.", 404);
    }

    return assignment;
};

const getQuestionAndOptionFields = (Questions, Options) => ({
    questionId: requireField(Questions, ["id", "question_id"], "question ID"),
    optionQuestionId: requireField(
        Options,
        ["question_id", "que_id", "feedback_question_id"],
        "option question ID"
    ),
    optionId: requireField(Options, ["id", "option_id"], "option ID"),
});

const loadQuestions = async (ctx, assignment, transaction) => {
    const { Questions, Options, FeedbackCategory } = ctx;

    const assignmentValues = assignment.get
        ? assignment.get({ plain: true })
        : assignment;

    const questionIds = [
        ...new Set(
            parseQuestionIds(
                assignmentValues.question_ids ??
                    assignmentValues.que_ids ??
                    assignmentValues.feedback_question_ids
            )
        ),
    ];

    if (!questionIds.length) return [];

    const fields = getQuestionAndOptionFields(Questions, Options);

    const questionIdField = fields.questionId;
    const optionQuestionIdField = fields.optionQuestionId;
    const optionIdField = fields.optionId;

    const questionOrderField = findField(Questions, [
        "order_by",
        "question_order",
        "sequence",
    ]);

    const optionOrderField = findField(Options, [
        "order_by",
        "option_order",
        "sequence",
        "option_sequence",
    ]);

    // Fetch assigned questions.
    const questions = await Questions.findAll({
        where: {
            [questionIdField]: { [Op.in]: questionIds },
        },
        transaction,
    });

    const questionMap = new Map();

    for (const question of questions) {
        const row = question.get
            ? question.get({ plain: true })
            : question;

        questionMap.set(Number(row[questionIdField]), row);
    }

    // Sort by the actual database order_by column.
    const orderedQuestions = questionIds
        .map((id) => questionMap.get(Number(id)))
        .filter(Boolean)
        .sort((a, b) => {
            const orderA = Number(
                questionOrderField
                    ? a[questionOrderField]
                    : a[questionIdField]
            );

            const orderB = Number(
                questionOrderField
                    ? b[questionOrderField]
                    : b[questionIdField]
            );

            const safeA = Number.isFinite(orderA) ? orderA : 0;
            const safeB = Number.isFinite(orderB) ? orderB : 0;

            return (
                safeA - safeB ||
                Number(a[questionIdField]) -
                    Number(b[questionIdField])
            );
        });

    // Fetch options for assigned questions only.
    const options = await Options.findAll({
        where: {
            [optionQuestionIdField]: {
                [Op.in]: questionIds,
            },
        },
        ...(optionOrderField && {
            order: [
                [optionQuestionIdField, "ASC"],
                [optionOrderField, "ASC"],
                [optionIdField, "ASC"],
            ],
        }),
        transaction,
    });

    const optionsByQuestion = new Map();

    for (const option of options) {
        const row = option.get
            ? option.get({ plain: true })
            : option;

        const questionId = Number(row[optionQuestionIdField]);

        if (!optionsByQuestion.has(questionId)) {
            optionsByQuestion.set(questionId, []);
        }

        optionsByQuestion.get(questionId).push({
            id: row[optionIdField],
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
                row[optionOrderField] ??
                    row[optionIdField] ??
                    0
            ),
        });
    }

    // Resolve question categories.
    const questionCategoryField = findField(Questions, [
        "category_id",
        "feedback_category_id",
        "que_category_id",
    ]);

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
                .map((question) =>
                    questionCategoryField
                        ? question[questionCategoryField]
                        : null
                )
                .filter((id) => id != null)
                .map(Number)
        ),
    ];

    const categories = categoryIds.length
        ? await FeedbackCategory.findAll({
              where: {
                  [categoryIdField]: {
                      [Op.in]: categoryIds,
                  },
              },
              transaction,
          })
        : [];

    const categoryMap = new Map(
        categories.map((category) => {
            const row = category.get
                ? category.get({ plain: true })
                : category;

            return [
                String(row[categoryIdField]),
                row[categoryNameField],
            ];
        })
    );

    // Return questions in order_by order.
    return orderedQuestions.map((question, index) => {
        const id = Number(question[questionIdField]);

        const categoryId = questionCategoryField
            ? question[questionCategoryField] ?? null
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

const getExistingAnswers = async (ctx, submissionId, transaction) => {
    const { Answers, AnswerOptions } = ctx;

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

    const answerIdField = requireField(Answers, ["id"], "answer ID");

    const answers = await Answers.findAll({
        where: { [answerSubmissionField]: submissionId },
        transaction,
    });

    const answerIds = answers.map((answer) => answer[answerIdField]);
    let selectedOptions = [];

    if (answerIds.length) {
        const optionAnswerField = requireField(
            AnswerOptions,
            ["answer_id"],
            "answer-option answer ID"
        );

        selectedOptions = await AnswerOptions.findAll({
            where: { [optionAnswerField]: { [Op.in]: answerIds } },
            transaction,
        });
    }

    const selectedByAnswer = new Map();

    for (const item of selectedOptions) {
        const row = item.get({ plain: true });
        const answerId = String(row.answer_id);

        if (!selectedByAnswer.has(answerId)) {
            selectedByAnswer.set(answerId, []);
        }

        selectedByAnswer.get(answerId).push(
            row.option_id ?? row.feedback_option_id
        );
    }

    const result = {};

    for (const answer of answers) {
        const row = answer.get({ plain: true });
        const questionId = String(row[answerQuestionField]);

        const selected = selectedByAnswer.get(String(row[answerIdField])) || [];

        result[questionId] =
            selected.length > 0
                ? selected.map(String)
                : row.answer_text ?? "";
    }

    return result;
};

const getSubmission = async (
    ctx,
    { formId, assignmentId, studentId, transaction, lock = false }
) => {
    const { Submissions } = ctx;

    const fields = {
        formId: requireField(Submissions, ["form_id"], "submission form ID"),
        assignmentId: requireField(
            Submissions,
            ["setting_id", "assignment_id"],
            "submission assignment ID"
        ),
        studentId: requireField(
            Submissions,
            ["student_id"],
            "submission student ID"
        ),
    };

    const where = {
        [fields.formId]: formId,
        [fields.assignmentId]: assignmentId,
        [fields.studentId]: studentId,
    };

    return Submissions.findOne({
        where,
        transaction,
        ...(lock && transaction
            ? { lock: transaction.LOCK.UPDATE }
            : {}),
    });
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

    const answerTextField = findField(Answers, [
        "answer_text",
        "answer",
    ]);

    const questionStatusField = findField(Answers, [
        "question_status",
    ]);

    const answerOptionAnswerField = requireField(
        AnswerOptions,
        ["answer_id"],
        "answer-option answer ID"
    );

    const answerOptionOptionField = requireField(
        AnswerOptions,
        ["option_id", "feedback_option_id"],
        "answer-option option ID"
    );

    const optionIdSet = new Set(
        questions.flatMap((question) =>
            (question.options || []).map((option) =>
                String(option.id)
            )
        )
    );

    // Track question IDs actually received in the request.
    const requestedQuestionIds = new Set(
        Object.keys(answersPayload).map(String)
    );

    // Reset every previously inserted answer omitted from this request.
    const existingAnswers = await Answers.findAll({
        where: {
            [answerSubmissionField]: submissionId,
        },
        transaction,
    });

    for (const answer of existingAnswers) {
        const answerData = answer.get({ plain: true });
        const questionId = String(
            answerData[answerQuestionField]
        );

        if (requestedQuestionIds.has(questionId)) {
            continue;
        }

        const updateValues = {};

        if (answerTextField) {
            updateValues[answerTextField] = null;
        }

        if (questionStatusField) {
            updateValues[questionStatusField] = "Pending";
        }

        if (Object.keys(updateValues).length > 0) {
            await answer.update(updateValues, { transaction });
        }

        // Remove all selected options for omitted questions.
        await AnswerOptions.destroy({
            where: {
                [answerOptionAnswerField]: answer.id,
            },
            transaction,
        });
    }

    // Save only the questions received in the request.
    for (const [questionId, rawValue] of Object.entries(
        answersPayload
    )) {
        const question = questionMap.get(String(questionId));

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

            for (const value of values) {
                if (!optionIdSet.has(value)) {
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
        }

        const answerText = isText
            ? String(rawValue ?? "")
            : null;

        const hasAnswer = isText
            ? answerText.trim() !== ""
            : values.length > 0;

        const [answer] = await Answers.findOrCreate({
            where: {
                [answerSubmissionField]: submissionId,
                [answerQuestionField]: question.id,
            },
            defaults: {
                [answerSubmissionField]: submissionId,
                [answerQuestionField]: question.id,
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

        const updateValues = {};

        if (answerTextField) {
            updateValues[answerTextField] = answerText;
        }

        if (questionStatusField) {
            updateValues[questionStatusField] = hasAnswer
                ? "Marked"
                : "Pending";
        }

        if (Object.keys(updateValues).length > 0) {
            await answer.update(updateValues, { transaction });
        }

        // Replace existing selections, including when cleared.
        await AnswerOptions.destroy({
            where: {
                [answerOptionAnswerField]: answer.id,
            },
            transaction,
        });

        if (!isText && values.length > 0) {
            await AnswerOptions.bulkCreate(
                values.map((optionId) => ({
                    [answerOptionAnswerField]: answer.id,
                    [answerOptionOptionField]: optionId,
                })),
                { transaction }
            );
        }
    }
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

    const assignmentData = assignment.get
        ? assignment.get({ plain: true })
        : assignment;

    let teacherName = "";
    let subjectName = assignmentData.subject_name || "";

    // Fetch teacher name from Users model.
    if (assignmentData.teacher_id && ctx.Teacher) {
        const teacher = await ctx.Teacher.findByPk(
            assignmentData.teacher_id,
            {
                attributes: [
                    "first_name",
                    "father_name",
                    "last_name"
                ],
                transaction
            }
        );

        if (teacher) {
            teacherName = [
                teacher.first_name,
                teacher.father_name,
                teacher.last_name
            ]
                .filter(value => value != null && String(value).trim())
                .map(value => String(value).trim())
                .join(" ");
        }
    }

    // Fetch subject name from Subject model.
    if (assignmentData.subject_id && ctx.Subject) {
        const subject = await ctx.Subject.findByPk(
            assignmentData.subject_id,
            {
                attributes: ["subject_name"],
                transaction
            }
        );

        if (subject) {
            subjectName = subject.subject_name || subjectName;
        }
    }

    const deadline = getDeadline(form, submission);
    const remainingSeconds = getRemainingSeconds(deadline);

    const submissionData = submission.get
        ? submission.get({ plain: true })
        : submission;

    return {
        form: {
            id: form.id,
            feedback_name: form.feedback_name,
            description: form.description,
            feedback_type: form.feedback_type,
            start_at: form.start_at,
            end_at: form.end_at,
            status: form.status
        },

        assignment: {
            ...assignmentData,
            teacher_name: teacherName,
            subject_name: subjectName
        },

        // Also provide names at the top level for easy frontend access.
        teacher_name: teacherName,
        subject_name: subjectName,

        submission: submissionData,

        questions: questions.map((question, index) => {
            const answer = savedAnswers[String(question.id)];

            const attended = Array.isArray(answer)
                ? answer.length > 0
                : String(answer ?? "").trim() !== "";

            return {
                ...question,
                serial_no: index + 1,
                attended
            };
        }),

        answers: savedAnswers,

        deadline_at: deadline
            ? deadline.toISOString()
            : null,

        remaining_seconds: remainingSeconds,
        is_expired: remainingSeconds === 0,

        is_submitted:
            String(submissionData.submission_status).toLowerCase() ===
            "submitted"
    };
};

const checkOpenForStart = (form) => {
    if (String(form.status).toLowerCase() !== "published") {
        throw badRequest("This feedback form is not published.", 403);
    }

    const now = Date.now();
    const startAt = toDate(form.start_at);
    const endAt = toDate(form.end_at);

    if (startAt && now < startAt.getTime()) {
        throw badRequest("Feedback has not started yet.", 403);
    }

    if (endAt && now >= endAt.getTime()) {
        throw badRequest("The feedback deadline has passed.", 403);
    }
};

const finalizeSubmission = async (
    ctx,
    submission,
    questions,
    transaction
) => {
    const { Answers, AnswerOptions, Submissions } = ctx;

    const submissionStatusField = requireField(
        Submissions,
        ["submission_status", "status"],
        "submission status"
    );

    const submittedAtField = findField(
        Submissions,
        ["submitted_at"]
    );

    const submissionId = submission.id;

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

    const textField = findField(Answers, [
        "answer_text",
        "answer",
    ]);

    const statusField = findField(Answers, [
        "question_status",
    ]);

    const optionAnswerField = requireField(
        AnswerOptions,
        ["answer_id"],
        "answer-option answer ID"
    );

    for (const question of questions) {
        const [answer] = await Answers.findOrCreate({
            where: {
                [submissionField]: submissionId,
                [questionField]: question.id,
            },
            defaults: {
                [submissionField]: submissionId,
                [questionField]: question.id,
                ...(textField && {
                    [textField]: null,
                }),
                ...(statusField && {
                    [statusField]: "Pending",
                }),
            },
            transaction,
        });

        const answerData = answer.get({ plain: true });

        const hasText =
            String(
                textField ? answerData[textField] ?? "" : ""
            ).trim().length > 0;

        const selectedOptionCount = await AnswerOptions.count({
            where: {
                [optionAnswerField]: answer.id,
            },
            transaction,
        });

        const attended = hasText || selectedOptionCount > 0;

        if (statusField) {
            await answer.update(
                {
                    [statusField]: attended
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

// GET /:formId/assignments/:assignmentId
export const getFeedbackAttempt = async (req, res) => {
    let transaction;
    try {
        const studentId = getStudentId(req);

        if (!studentId) {
            throw badRequest("Student login is required.", 401);
        }

        const ctx = await getModels(req);
        const formId = Number(req.params.formId);
        const assignmentId = Number(req.params.assignmentId);

        const form = await ctx.FeedbackForms.findByPk(formId);

        if (!form) throw badRequest("Feedback form not found.", 404);

        const assignment = await getAssignment(
            ctx.Assignments,
            formId,
            assignmentId,
            transaction
        );

        const submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            studentId,
        });

        if (!submission) {
            throw badRequest("Start the feedback attempt first.", 404);
        }

        const data = await buildResponse(
            ctx,
            form,
            assignment,
            submission
        );

        if (
            !data.is_submitted &&
            data.is_expired
        ) {
            const transaction = await ctx.sequelize.transaction();

            try {
                const lockedSubmission = await getSubmission(ctx, {
                    formId,
                    assignmentId,
                    studentId,
                    transaction,
                    lock: true,
                });

                if (
                    lockedSubmission &&
                    String(lockedSubmission.submission_status).toLowerCase() !==
                        "submitted"
                ) {
                    const questions = await loadQuestions(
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
                await transaction.rollback();
                throw error;
            }

            const updated = await getSubmission(ctx, {
                formId,
                assignmentId,
                studentId,
            });

            return res.json({
                success: true,
                message: "Feedback deadline expired. Attempt finalized.",
                data: await buildResponse(
                    ctx,
                    form,
                    assignment,
                    updated
                ),
            });
        }

        return res.json({ success: true, data });
    } catch (error) {
        return sendError(res, error);
    }
};

// POST /:formId/assignments/:assignmentId/start
export const startFeedbackAttempt = async (req, res) => {
    let transaction;

    try {
        const studentId = getStudentId(req);

        if (!studentId) {
            throw badRequest("Student login is required.", 401);
        }

        const ctx = await getModels(req);
        const formId = Number(req.params.formId);
        const assignmentId = Number(req.params.assignmentId);

        transaction = await ctx.sequelize.transaction();

        const form = await ctx.FeedbackForms.findByPk(formId, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (!form) throw badRequest("Feedback form not found.", 404);

        checkOpenForStart(form);

        const assignment = await getAssignment(
            ctx.Assignments,
            formId,
            assignmentId,
            transaction
        );

        let submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            studentId,
            transaction,
            lock: true,
        });

        if (
            submission &&
            String(submission.submission_status).toLowerCase() === "submitted"
        ) {
            throw badRequest("This feedback has already been submitted.", 409);
        }

        if (!submission) {
            const values = {
                form_id: formId,
                setting_id: assignmentId,
                student_id: studentId,
                submission_status: "in_progress",
                started_at: new Date(),
            };

            if (findField(ctx.Submissions, ["teacher_id"])) {
                values.teacher_id =
                    assignment.teacher_id ?? null;
            }

            submission = await ctx.Submissions.create(values, {
                transaction,
            });
        }else{
            // Existing attempt: update started_at when Start Exam is clicked.
            await submission.update(
                {
                    started_at: new Date(),
                },
                { transaction }
            );
        }

        const deadline = getDeadline(form, submission);

        if (deadline && Date.now() >= deadline.getTime()) {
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

            const teacherName =
                [
                    assignment.teacher?.first_name,
                    assignment.teacher?.father_name,
                    assignment.teacher?.last_name,
                ]
                .filter(Boolean)
                .join(" ") ||
            null;

            const subjectName =
                assignment.subject?.subject_name ||
                null;

            await transaction.commit();

            return res.status(200).json({
                success: true,
                message: "Deadline has passed. Feedback was finalized.",
                data: await buildResponse(
                    ctx,
                    form,
                    teacherName,
                    subjectName,
                    assignment,
                    submission
                ),
            });
        }

        await transaction.commit();

        return res.json({
            success: true,
            message: "Feedback attempt started.",
            data: await buildResponse(
                ctx,
                form,
                assignment,
                submission
            ),
        });
    } catch (error) {
        if (transaction && !transaction.finished) {
            await transaction.rollback();
        }

        return sendError(res, error);
    }
};

// PUT /:formId/assignments/:assignmentId/draft
export const saveFeedbackDraft = async (req, res) => {
    let transaction;

    try {
        const studentId = getStudentId(req);

        if (!studentId) {
            throw badRequest("Student login is required.", 401);
        }

        const ctx = await getModels(req);
        const formId = Number(req.params.formId);
        const assignmentId = Number(req.params.assignmentId);

        transaction = await ctx.sequelize.transaction();

        const form = await ctx.FeedbackForms.findByPk(formId, {
            transaction,
        });

        if (!form) throw badRequest("Feedback form not found.", 404);

        const assignment = await getAssignment(
            ctx.Assignments,
            formId,
            assignmentId,
            transaction
        );

        const submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            studentId,
            transaction,
            lock: true,
        });

        if (!submission) {
            throw badRequest("Start the feedback attempt first.", 404);
        }

        if (
            String(submission.submission_status).toLowerCase() === "submitted"
        ) {
            throw badRequest("Submitted feedback cannot be changed.", 409);
        }

        const deadline = getDeadline(form, submission);

        const questions = await loadQuestions(
            ctx,
            assignment,
            transaction
        );

        if (deadline && Date.now() >= deadline.getTime()) {
            await finalizeSubmission(
                ctx,
                submission,
                questions,
                transaction
            );

            await transaction.commit();

            return res.status(200).json({
                success: true,
                auto_submitted: true,
                message: "Time expired. Feedback has been finalized.",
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

const submitFeedback = async (req, res, autoSubmit = false) => {
    let transaction;

    try {
        const studentId = getStudentId(req);

        if (!studentId) {
            throw badRequest("Student login is required.", 401);
        }

        const ctx = await getModels(req);
        const formId = Number(req.params.formId);
        const assignmentId = Number(req.params.assignmentId);

        transaction = await ctx.sequelize.transaction();

        const form = await ctx.FeedbackForms.findByPk(formId, {
            transaction,
        });

        if (!form) throw badRequest("Feedback form not found.", 404);

        const assignment = await getAssignment(
            ctx.Assignments,
            formId,
            assignmentId,
            transaction
        );

        const submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            studentId,
            transaction,
            lock: true,
        });

        if (!submission) {
            throw badRequest("Feedback attempt not found.", 404);
        }

        if (
            String(submission.submission_status).toLowerCase() === "submitted"
        ) {
            await transaction.commit();

            return res.json({
                success: true,
                message: "Feedback has already been submitted.",
                already_submitted: true,
            });
        }

        const questions = await loadQuestions(
            ctx,
            assignment,
            transaction
        );

        const deadline = getDeadline(form, submission);
        const expired = deadline && Date.now() >= deadline.getTime();

        // If a deadline passed, treat the request as auto-submit.
        const finalAutoSubmit = autoSubmit || Boolean(expired);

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
            const saved = await getExistingAnswers(
                ctx,
                submission.id,
                transaction
            );

            const missing = questions.filter((question) => {
                if (!question.is_compulsory) return false;

                const answer = saved[String(question.id)];

                return Array.isArray(answer)
                    ? answer.length === 0
                    : String(answer ?? "").trim() === "";
            });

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

// POST /:formId/assignments/:assignmentId/submit
export const manuallySubmitFeedback = (req, res) =>
    submitFeedback(req, res, false);

// POST /:formId/assignments/:assignmentId/auto-submit
export const autoSubmitFeedback = (req, res) =>
    submitFeedback(req, res, true);

// GET /:formId/assignments/:assignmentId/status
export const getFeedbackStatus = async (req, res) => {
    try {
        const studentId = getStudentId(req);

        if (!studentId) {
            throw badRequest("Student login is required.", 401);
        }

        const ctx = await getModels(req);
        const formId = Number(req.params.formId);
        const assignmentId = Number(req.params.assignmentId);

        const form = await ctx.FeedbackForms.findByPk(formId);

        if (!form) throw badRequest("Feedback form not found.", 404);

        const submission = await getSubmission(ctx, {
            formId,
            assignmentId,
            studentId,
        });

        if (!submission) {
            return res.json({
                success: true,
                started: false,
                submitted: false,
                remaining_seconds: null,
            });
        }

        const deadline = getDeadline(form, submission);
        const remainingSeconds = getRemainingSeconds(deadline);
        const submitted =
            String(submission.submission_status).toLowerCase() === "submitted";

        return res.json({
            success: true,
            started: true,
            submitted,
            submission_id: submission.id,
            started_at: submission.started_at,
            submitted_at: submission.submitted_at ?? null,
            deadline_at: deadline ? deadline.toISOString() : null,
            remaining_seconds: remainingSeconds,
            is_expired: remainingSeconds === 0,
        });
    } catch (error) {
        return sendError(res, error);
    }
};
