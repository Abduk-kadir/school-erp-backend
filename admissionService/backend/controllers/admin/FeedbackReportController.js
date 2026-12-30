import PDFDocument from "pdfkit";
import { Op } from "sequelize";
import { getDB } from "../../config/db.js";
import { initModels } from "../../models/index.js";
import { getAcademicYearId } from "../../utils/academicYear.js";
import { schoolDetails } from "../../utils/schoolDetails.js";

const PAGE_MARGIN = 28;
const BOTTOM_MARGIN = 28;

const getField = (Model, candidates) =>
    candidates.find((key) => Model?.rawAttributes?.[key]);

const requiredField = (Model, candidates, label) => {
    const field = getField(Model, candidates);

    if (!field) {
        throw new Error(
            `Missing ${label} field in model ${Model?.name || "unknown"}. ` +
                `Available fields: ${Object.keys(
                    Model?.rawAttributes || {}
                ).join(", ")}`
        );
    }

    return field;
};

const number = (value) => Number(value || 0);

const text = (value) => String(value ?? "").trim() || "-";

const parseQuestionIds = (value) => {
    const values = Array.isArray(value)
        ? value
        : String(value ?? "").split(",");

    return [
        ...new Set(
            values
                .map((id) => String(id).trim())
                .filter((id) => /^\d+$/.test(id))
                .map(Number)
                .filter(
                    (id) => Number.isSafeInteger(id) && id > 0
                )
        ),
    ];
};

const getSchoolValue = (school, fields) => {
    for (const field of fields) {
        if (school?.[field] != null && String(school[field]).trim()) {
            return String(school[field]).trim();
        }
    }

    return "";
};

const getRecordName = async (Model, id, candidates) => {
    if (!Model || id == null || id === "") {
        return "-";
    }

    const nameField = getField(Model, candidates);

    if (!nameField) {
        return "-";
    }

    const record = await Model.findByPk(id, {
        attributes: [nameField],
        raw: true,
    });

    return text(record?.[nameField]);
};

const getReportData = async (models, filters) => {
    const {
        FeedbackForms: Forms,
        FeedbackQueAssignmentSettings: Assignments,
        FeedbackSubmissions: Submissions,
        FeedbackAnswers: Answers,
        FeedbackAnswerOptions: AnswerOptions,
        FeedbackQuestions: Questions,
        FeedbackOptions: Options,
        Class: Classes,
        Division: Divisions,
        Subject: Subjects,
        Users,
    } = models;

    const form = await Forms.findByPk(filters.formId, {
        raw: true,
    });

    if (!form) {
        const error = new Error("Feedback form not found.");
        error.status = 404;
        throw error;
    }

    const formType = String(
        form.feedback_type ??
        form.form_type ??
        form.target_type ??
        ""
    ).trim().toLowerCase();

    const isTeacherForm = formType === "teacher";

    // Only Teacher forms may omit class and division.
    if (!isTeacherForm && (!filters.classId || !filters.divisionId)) {
        const error = new Error(
            "form_id, class_id and division_id are required for Student and Parent feedback forms."
        );
        error.status = 400;
        throw error;
    }

    const assignmentFields = {
        id: requiredField(Assignments, ["id"], "assignment ID"),
        form: requiredField(
            Assignments,
            ["form_id", "feedback_form_id"],
            "assignment form ID"
        ),
        class: requiredField(
            Assignments,
            ["class_id"],
            "assignment class ID"
        ),
        division: requiredField(
            Assignments,
            ["division_id", "div"],
            "assignment division ID"
        ),
        teacher: getField(Assignments, ["teacher_id"]),
        subject: getField(Assignments, ["subject_id"]),
        questionIds: requiredField(
            Assignments,
            ["question_ids", "que_ids", "feedback_question_ids"],
            "assignment question IDs"
        ),
    };

    const where = {
        [assignmentFields.form]: filters.formId,
    };

    if (filters.classId) {
        where[assignmentFields.class] = filters.classId;
    }

    if (filters.divisionId) {
        where[assignmentFields.division] = filters.divisionId;
    }

    if (filters.teacherId && assignmentFields.teacher) {
        where[assignmentFields.teacher] = filters.teacherId;
    }

    if (filters.subjectId && assignmentFields.subject) {
        where[assignmentFields.subject] = filters.subjectId;
    }

    const assignments = await Assignments.findAll({
        where,
        raw: true,
    });

    if (!assignments.length) {
        const error = new Error(
            "No feedback assignments match the selected filters."
        );
        error.status = 404;
        throw error;
    }

    const assignmentIds = assignments.map(
        (assignment) => assignment[assignmentFields.id]
    );

    const uniqueQuestionIds = [
        ...new Set(
            assignments.flatMap((assignment) =>
                parseQuestionIds(
                    assignment[assignmentFields.questionIds]
                )
            )
        ),
    ];

    const getAssignmentName = async (Model, id, candidates) =>
        getRecordName(Model, id, candidates);

    const firstAssignment = assignments[0];

    const classNames = new Set();
    const divisionNames = new Set();
    const teacherNames = new Set();
    const subjectNames = new Set();

    for (const assignment of assignments) {
        if (assignment[assignmentFields.class] != null) {
            classNames.add(
                await getAssignmentName(
                    Classes,
                    assignment[assignmentFields.class],
                    ["class"]
                )
            );
        }

        if (assignment[assignmentFields.division] != null) {
            divisionNames.add(
                await getAssignmentName(
                    Divisions,
                    assignment[assignmentFields.division],
                    ["division_name", "division"]
                )
            );
        }

        if (
            assignmentFields.teacher &&
            assignment[assignmentFields.teacher] != null
        ) {
            const teacher = await Users.findByPk(
                assignment[assignmentFields.teacher],
                {
                    attributes: [
                        "first_name",
                        "father_name",
                        "last_name",
                    ],
                    raw: true,
                }
            );

            const teacherName = teacher
                ? [
                    teacher.first_name,
                    teacher.father_name,
                    teacher.last_name,
                ]
                    .filter(
                        (name) =>
                            name != null &&
                            String(name).trim() !== ""
                    )
                    .join(" ") || "-"
                : "-";

            teacherNames.add(teacherName);
        }

        if (
            assignmentFields.subject &&
            assignment[assignmentFields.subject] != null
        ) {
            subjectNames.add(
                await getAssignmentName(
                    Subjects,
                    assignment[assignmentFields.subject],
                    [
                        "subject_name",
                        "subjectName",
                        "name",
                        "subject",
                    ]
                )
            );
        }
    }

    const joinedNames = (values) => {
        const names = [...values].filter(
            (value) => value && value !== "-"
        );

        if (!names.length) return "-";
        if (names.length === 1) return names[0];

        return "Multiple";
    };

    const assignmentDetails = {
        className: joinedNames(classNames),
        divisionName: joinedNames(divisionNames),
        teacherName: joinedNames(teacherNames),
        subjectName: joinedNames(subjectNames),
    };

    if (!uniqueQuestionIds.length) {
        return {
            form,
            assignment: firstAssignment,
            assignments,
            assignmentIds,
            assignmentDetails,
            totalResponded: 0,
            questions: [],
        };
    }

    const submissionFormField = requiredField(
        Submissions,
        ["form_id"],
        "submission form ID"
    );

    const submissionSettingField = requiredField(
        Submissions,
        ["setting_id"],
        "submission setting ID"
    );

    const submissionIdField = requiredField(
        Submissions,
        ["id"],
        "submission ID"
    );

    const submitted = await Submissions.findAll({
        where: {
            [submissionFormField]: filters.formId,
            [submissionSettingField]: {
                [Op.in]: assignmentIds,
            },
        },
        attributes: [submissionIdField],
        raw: true,
    });

    const submissionIds = [
        ...new Set(
            submitted.map((item) => item[submissionIdField])
        ),
    ];

    const totalResponded = submissionIds.length;

    const questionIdField = requiredField(
        Questions,
        ["id", "question_id"],
        "question ID"
    );

    const questionTextField = requiredField(
        Questions,
        ["question_text", "que_text", "question", "title"],
        "question text"
    );

    const questionTypeField = requiredField(
        Questions,
        ["question_type", "que_type", "type"],
        "question type"
    );

    const questionRecords = await Questions.findAll({
        where: {
            [questionIdField]: {
                [Op.in]: uniqueQuestionIds,
            },
        },
        raw: true,
    });

    const questionMap = new Map(
        questionRecords.map((question) => [
            String(question[questionIdField]),
            question,
        ])
    );

    const orderedQuestions = uniqueQuestionIds
        .map((id) => questionMap.get(String(id)))
        .filter(Boolean);

    const optionIdField = requiredField(
        Options,
        ["id", "option_id"],
        "option ID"
    );

    const optionQuestionField = requiredField(
        Options,
        [
            "question_id",
            "que_id",
            "feedback_question_id",
        ],
        "option question ID"
    );

    const optionLabelField = getField(
        Options,
        ["opt_label", "option_label", "label"]
    );

    const optionTextField = getField(
        Options,
        ["opt_text", "option_text", "option_name", "text"]
    );

    const optionOrderField = getField(
        Options,
        ["order_by", "option_order", "sequence", "option_sequence"]
    );

    const optionActiveField = getField(
        Options,
        ["is_active"]
    );

    const optionWhere = {
        [optionQuestionField]: {
            [Op.in]: orderedQuestions.map(
                (question) => question[questionIdField]
            ),
        },
    };

    if (optionActiveField) {
        optionWhere[optionActiveField] = 1;
    }

    const options = await Options.findAll({
        where: optionWhere,
        raw: true,
    });

    const answerIdField = requiredField(
        Answers,
        ["id"],
        "answer ID"
    );

    const answerSubmissionField = requiredField(
        Answers,
        ["submission_id"],
        "answer submission ID"
    );

    const answerQuestionField = requiredField(
        Answers,
        ["question_id"],
        "answer question ID"
    );

    const answerTextField = getField(
        Answers,
        ["answer_text"]
    );

    const answers = submissionIds.length
        ? await Answers.findAll({
            where: {
                [answerSubmissionField]: {
                    [Op.in]: submissionIds,
                },
                [answerQuestionField]: {
                    [Op.in]: orderedQuestions.map(
                        (question) => question[questionIdField]
                    ),
                },
            },
            raw: true,
        })
        : [];

    const answerOptionAnswerField = requiredField(
        AnswerOptions,
        ["answer_id"],
        "answer-option answer ID"
    );

    const answerOptionOptionField = requiredField(
        AnswerOptions,
        ["option_id"],
        "answer-option option ID"
    );

    const answerIds = [
        ...new Set(
            answers.map((answer) => answer[answerIdField])
        ),
    ];

    const answerOptionRows = answerIds.length
        ? await AnswerOptions.findAll({
            where: {
                [answerOptionAnswerField]: {
                    [Op.in]: answerIds,
                },
            },
            raw: true,
        })
        : [];

    const answerQuestionMap = new Map(
        answers.map((answer) => [
            String(answer[answerIdField]),
            String(answer[answerQuestionField]),
        ])
    );

    const optionAnswerSets = new Map();

    for (const link of answerOptionRows) {
        const answerId = String(
            link[answerOptionAnswerField]
        );

        const questionId = answerQuestionMap.get(answerId);

        if (!questionId) continue;

        const optionId = String(
            link[answerOptionOptionField]
        );

        const key = `${questionId}_${optionId}`;

        if (!optionAnswerSets.has(key)) {
            optionAnswerSets.set(key, new Set());
        }

        optionAnswerSets.get(key).add(answerId);
    }

    const textAnswerCounts = new Map();

    const questionTypeMap = new Map(
        orderedQuestions.map((question) => [
            String(question[questionIdField]),
            String(question[questionTypeField] || ""),
        ])
    );

    for (const answer of answers) {
        const questionId = String(
            answer[answerQuestionField]
        );

        const type = questionTypeMap.get(questionId) || "";

        if (!/text|textarea|descriptive|paragraph/i.test(type)) {
            continue;
        }

        const answerValue = answerTextField
            ? String(answer[answerTextField] ?? "").trim()
            : "";

        if (answerValue) {
            textAnswerCounts.set(
                questionId,
                (textAnswerCounts.get(questionId) || 0) + 1
            );
        }
    }

    const questionsWithCounts = orderedQuestions.map(
        (question) => {
            const questionId = String(
                question[questionIdField]
            );

            const questionOptions = options
                .filter(
                    (option) =>
                        String(option[optionQuestionField]) === questionId
                )
                .sort((a, b) => {
                    const order = optionOrderField
                        ? number(a[optionOrderField]) -
                          number(b[optionOrderField])
                        : 0;

                    return (
                        order ||
                        number(a[optionIdField]) -
                        number(b[optionIdField])
                    );
                })
                .map((option) => {
                    const optionId = String(
                        option[optionIdField]
                    );

                    const key = `${questionId}_${optionId}`;

                    return {
                        id: optionId,
                        label: optionLabelField
                            ? option[optionLabelField]
                            : "",
                        text: optionTextField
                            ? option[optionTextField]
                            : "",
                        count: optionAnswerSets.get(key)?.size || 0,
                    };
                });

            return {
                id: question[questionIdField],
                question: question[questionTextField],
                type: question[questionTypeField],
                options: questionOptions,
                textCount: textAnswerCounts.get(questionId) || 0,
            };
        }
    );

    return {
        form,
        assignment: firstAssignment,
        assignments,
        assignmentIds,
        assignmentDetails,
        totalResponded,
        questions: questionsWithCounts,
    };
};

// Compact, professional PDF layout without tables or grid borders.
const CONTENT_TOP = 28;
const FOOTER_HEIGHT = 24;

const getPageBottom = (doc) =>
    doc.page.height - 34;

const drawHeader = (
    doc,
    report,
    filters,
    school,
    academicYearName
) => {
    const margin = PAGE_MARGIN;
    const width = doc.page.width - margin * 2;

    const schoolName =
        getSchoolValue(school, [
            "school_name",
            "name",
            "institute_name",
        ]) ||
        process.env.SCHOOL_NAME ||
        "School Name";

    const schoolAddress =
        getSchoolValue(school, [
            "school_address",
            "address",
            "institute_address",
            "full_address",
        ]) ||
        process.env.SCHOOL_ADDRESS ||
        "";

    let y = CONTENT_TOP;

    doc.font("Helvetica-Bold")
        .fontSize(14)
        .fillColor("#17365D")
        .text(schoolName, margin, y, {
            width,
            align: "center",
        });

    y = doc.y + 2;

    if (schoolAddress) {
        doc.font("Helvetica-Bold")
            .fontSize(8)
            .fillColor("#475569")
            .text(schoolAddress, margin, y, {
                width,
                align: "center",
            });

        y = doc.y + 5;
    } else {
        y += 5;
    }

    doc.save();
    doc.lineWidth(1)
        .strokeColor("#CBD5E1")
        .moveTo(margin, y)
        .lineTo(doc.page.width - margin, y)
        .stroke();
    doc.restore();

    y += 7;

    doc.font("Helvetica-Bold")
        .fontSize(11)
        .fillColor("#111827")
        .text("FEEDBACK RESPONSE REPORT", margin, y, {
            width,
            align: "center",
        });

    y = doc.y + 4;

    doc.font("Helvetica-Bold")
        .fontSize(8)
        .fillColor("#334155")
        .text(
            `Academic Year: ${text(academicYearName)}`,
            margin,
            y,
            {
                width,
                align: "center",
            }
        );

    y = doc.y + 10;

    const details = [
        [
            "Feedback Form",
            report.form.feedback_name ||
                `Form ${filters.formId}`,
        ],
        [
            "Class / Division",
            `${text(report.assignmentDetails?.className)} / ${text(report.assignmentDetails?.divisionName)}`,
        ],
        [
            "Teacher",
            report.assignmentDetails?.teacherName || "-",
        ],
        [
            "Subject",
            report.assignmentDetails?.subjectName || "-",
        ],
        [
            "Total Responded",
            String(report.totalResponded ?? 0),
        ],
    ];

    const gap = 24;
    const colWidth = (width - gap) / 2;
    const lineHeight = 13;

    details.forEach(([label, value], index) => {
        const col = index % 2;
        const row = Math.floor(index / 2);
        const x = margin + col * (colWidth + gap);
        const lineY = y + row * lineHeight;

        doc.font("Helvetica-Bold")
            .fontSize(8)
            .fillColor("#334155")
            .text(`${label}:`, x, lineY, {
                width: 88,
            });

        doc.font(
            label === "Total Responded"
                ? "Helvetica-Bold"
                : "Helvetica-Bold"
        )
            .fontSize(8)
            .fillColor("#111827")
            .text(text(value), x + 88, lineY, {
                width: colWidth - 88,
            });
    });

    y += Math.ceil(details.length / 2) * lineHeight + 7;

    doc.save();
    doc.lineWidth(0.6)
        .strokeColor("#CBD5E1")
        .moveTo(margin, y)
        .lineTo(doc.page.width - margin, y)
        .stroke();
    doc.restore();

    return y + 9;
};

const addContentPage = (doc) => {
    doc.addPage();
    return CONTENT_TOP;
};

const ensureSpace = (doc, y, requiredHeight) => {
    const bottom = getPageBottom(doc);

    if (y + requiredHeight <= bottom) {
        return y;
    }

    return addContentPage(doc);
};

// Render questions and option counts as compact text.
const drawQuestion = (
    doc,
    question,
    index,
    initialY
) => {
    const margin = PAGE_MARGIN;
    const width = doc.page.width - margin * 2;
    const bottom = getPageBottom(doc);

    const isText =
        /text|textarea|descriptive|paragraph/i.test(
            String(question.type || "")
        );

    const title =
        `Q${index + 1}. ${text(question.question)}`;

    doc.font("Helvetica-Bold").fontSize(9);

    const titleHeight = doc.heightOfString(title, {
        width,
        lineGap: 1,
    });

    let y = ensureSpace(
        doc,
        initialY,
        titleHeight + 28
    );

    // Small accent bar instead of a table or box.
    doc.save();
    doc.fillColor("#17365D")
        .roundedRect(
            margin,
            y + 1,
            3,
            Math.max(13, Math.min(titleHeight, 30)),
            1.5
        )
        .fill();
    doc.restore();

    doc.font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#172033")
        .text(title, margin + 9, y, {
            width: width - 9,
            lineGap: 1,
        });

    y = doc.y + 3;

    if (isText) {
        const responseLabel =
            `Written responses: ${number(question.textCount)}`;

        doc.font("Helvetica-Bold")
            .fontSize(8)
            .fillColor("#475569")
            .text(responseLabel, margin + 9, y, {
                width: width - 9,
            });

        y = doc.y + 5;
    } else {
        const options =
            Array.isArray(question.options) &&
            question.options.length
                ? question.options
                : [
                      {
                          label: "",
                          text: "No active options",
                          count: 0,
                      },
                  ];

        options.forEach((option, optionIndex) => {
            const optionName = [
                option.label,
                option.text,
            ]
                .map((value) => String(value ?? "").trim())
                .filter(Boolean)
                .join(" - ") ||
                `Option ${optionIndex + 1}`;

            const line =
                `•  ${optionName}   (${number(option.count)} responses)`;

            doc.font("Helvetica-Bold").fontSize(8);

            const lineHeight = doc.heightOfString(line, {
                width: width - 18,
                lineGap: 1,
            });

            if (y + lineHeight + 2 > bottom) {
                y = addContentPage(doc);

                doc.font("Helvetica-Bold")
                    .fontSize(7)
                    .fillColor("#64748B")
                    .text(
                        `Q${index + 1} continued`,
                        margin + 9,
                        y
                    );

                y = doc.y + 3;
            }

            doc.font("Helvetica-Bold")
                .fontSize(8)
                .fillColor("#334155")
                .text(line, margin + 9, y, {
                    width: width - 18,
                    lineGap: 1,
                });

            y = doc.y + 1.5;
        });

        y += 3;
    }

    // A light separator between questions, without grid lines.
    if (y + 5 < bottom) {
        doc.save();
        doc.lineWidth(0.35)
            .strokeColor("#E2E8F0")
            .moveTo(margin + 9, y)
            .lineTo(doc.page.width - margin, y)
            .stroke();
        doc.restore();
    }

    return y + 6;
};


const drawSelectionMark = (doc, x, y, type, checked) => {
    const size = 8;
    const centerY = y + 4;

    doc.save();
    doc.lineWidth(0.9).strokeColor("#334155");

    if (type === "radio") {
        doc.circle(x + 4, centerY, 3.5).stroke();

        if (checked) {
            doc.circle(x + 4, centerY, 1.8)
                .fillColor("#17365D")
                .fill();
        }
    } else {
        doc.rect(x, y, size, size).stroke();

        if (checked) {
            doc.lineWidth(1.4)
                .strokeColor("#17365D")
                .moveTo(x + 1.5, y + 4)
                .lineTo(x + 3.3, y + 6)
                .lineTo(x + 6.7, y + 1.5)
                .stroke();
        }
    }

    doc.restore();
};

const drawStudentQuestion = (doc, question, index, initialY, selectedOptions, textAnswers) => {
    const margin = PAGE_MARGIN;
    const width = doc.page.width - margin * 2;
    const bottom = getPageBottom(doc);
    const questionId = String(question.id);

    const isText = /text|textarea|descriptive|paragraph/i.test(
        String(question.type || "")
    );

    const isMultiple = /multiple|checkbox/i.test(
        String(question.type || "")
    );

    const title = `Q${index + 1}. ${text(question.question)}`;

    doc.font("Helvetica-Bold").fontSize(9);

    const titleHeight = doc.heightOfString(title, {
        width: width - 10,
        lineGap: 1,
    });

    let y = ensureSpace(doc, initialY, titleHeight + 26);

    doc.save();
    doc.fillColor("#17365D")
        .roundedRect(
            margin,
            y + 1,
            3,
            Math.max(13, Math.min(titleHeight, 30)),
            1.5
        )
        .fill();
    doc.restore();

    doc.font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#172033")
        .text(title, margin + 9, y, {
            width: width - 9,
            lineGap: 1,
        });

    y = doc.y + 4;

    if (isText) {
        const response = textAnswers.get(questionId) || "";

        const responseText = response
            ? `Response: ${response}`
            : "Response: Not answered";

        doc.font("Helvetica")
            .fontSize(8)
            .fillColor("#334155");

        const responseHeight = doc.heightOfString(responseText, {
            width: width - 18,
            lineGap: 1,
        });

        y = ensureSpace(doc, y, responseHeight + 5);

        doc.font("Helvetica")
            .fontSize(8)
            .fillColor("#334155")
            .text(responseText, margin + 9, y, {
                width: width - 18,
                lineGap: 1,
            });

        y = doc.y + 5;
    } else {
        const options = Array.isArray(question.options)
            ? question.options
            : [];

        if (!options.length) {
            doc.font("Helvetica")
                .fontSize(8)
                .fillColor("#64748B")
                .text(
                    "No options configured.",
                    margin + 18,
                    y
                );

            y = doc.y + 4;
        }

        for (let optionIndex = 0; optionIndex < options.length; optionIndex++) {
            const option = options[optionIndex];
            const optionId = String(option.id);
            const selectedSet = selectedOptions.get(questionId) || new Set();

            const checked = [...selectedSet].some(
                (selectedId) => String(selectedId) === optionId
            );

            const optionName = [
                option.label,
                option.text,
            ]
                .map((value) => String(value ?? "").trim())
                .filter(Boolean)
                .join(" - ") || `Option ${optionIndex + 1}`;

            doc.font("Helvetica").fontSize(8);

            const optionHeight = doc.heightOfString(optionName, {
                width: width - 36,
                lineGap: 1,
            });

            if (y + Math.max(10, optionHeight) + 3 > bottom) {
                y = addContentPage(doc);

                doc.font("Helvetica-Oblique")
                    .fontSize(7)
                    .fillColor("#64748B")
                    .text(`Q${index + 1} continued`, margin + 9, y);

                y = doc.y + 4;
            }

            drawSelectionMark(
                doc,
                margin + 10,
                y + 1,
                isMultiple ? "checkbox" : "radio",
                checked
            );

            doc.font("Helvetica")
                .fontSize(8)
                .fillColor("#334155")
                .text(optionName, margin + 25, y, {
                    width: width - 35,
                    lineGap: 1,
                });

            y = Math.max(doc.y, y + 10) + 2;
        }

        y += 2;
    }

    if (y + 5 < bottom) {
        doc.save();
        doc.lineWidth(0.35)
            .strokeColor("#E2E8F0")
            .moveTo(margin + 9, y)
            .lineTo(doc.page.width - margin, y)
            .stroke();
        doc.restore();
    }

    return y + 6;
};

export const downloadStudentFeedbackReport = async (req, res, next) => {
    try {
        const {
            form_id,
            class_id,
            division_id,
            subject_id,
            teacher_id,
            format = "pdf",
        } = req.query;

        if (!form_id) {
            return res.status(400).json({
                success: false,
                message: "form_id is required.",
            });
        }

        if (
            !Number.isSafeInteger(Number(form_id)) ||
            Number(form_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid form_id.",
            });
        }

        if (String(format).toLowerCase() !== "pdf") {
            return res.status(400).json({
                success: false,
                message: "Only PDF format is supported.",
            });
        }

        const academicYearId = getAcademicYearId(req);

        if (!academicYearId) {
            return res.status(400).json({
                success: false,
                message: "Academic year not found in session.",
            });
        }

        const sequelize = await getDB(academicYearId);
        const models = initModels(sequelize);

        const requiredModels = [
            "FeedbackForms",
            "FeedbackQueAssignmentSettings",
            "FeedbackSubmissions",
            "FeedbackAnswers",
            "FeedbackAnswerOptions",
            "FeedbackQuestions",
            "FeedbackOptions",
            "Class",
            "Division",
            "Subject",
            "Users",
            "AcademicYear",
        ];

        const missing = requiredModels.filter((name) => !models[name]);

        if (missing.length) {
            throw new Error(
                `Models not registered in initModels(): ${missing.join(", ")}`
            );
        }

        const academicYearRecord = await models.AcademicYear.findByPk(
            academicYearId,
            {
                attributes: ["academic_year_name"],
                raw: true,
            }
        );

        const academicYearName =
            academicYearRecord?.academic_year_name || "-";

        const filters = {
            formId: Number(form_id),
            classId: class_id || null,
            divisionId: division_id || null,
            teacherId: teacher_id || null,
            subjectId: subject_id || null,
        };

        // Load the selected form, assignment, questions and heading details.
        const report = await getReportData(models, filters);

        const questionOrderField = getField(
            models.FeedbackQuestions,
            ["order_by", "question_order", "display_order", "sequence_no", "serial_no"]
        );

        if (questionOrderField) {
            report.questions = [...report.questions].sort((a, b) => {
                const orderA = Number(a[questionOrderField] ?? 0);
                const orderB = Number(b[questionOrderField] ?? 0);

                return orderA - orderB || Number(a.id) - Number(b.id);
            });
        }
        const Submissions = models.FeedbackSubmissions;
        const Answers = models.FeedbackAnswers;
        const AnswerOptions = models.FeedbackAnswerOptions;

        const submissionFormField = requiredField(
            Submissions,
            ["form_id"],
            "submission form ID"
        );

        const submissionSettingField = requiredField(
            Submissions,
            ["setting_id"],
            "submission setting ID"
        );

        const submissionIdField = requiredField(
            Submissions,
            ["id"],
            "submission ID"
        );

        // Get every submission belonging to this selected assignment.
        const submissions = await Submissions.findAll({
            where: {
                [submissionFormField]: filters.formId,
                [submissionSettingField]: {
                    [Op.in]: report.assignmentIds,
                },
            },
            attributes: [submissionIdField],
            order: [[submissionIdField, "ASC"]],
            raw: true,
        });

        const submissionIds = submissions.map(
            (item) => item[submissionIdField]
        );

        if (!submissionIds.length) {
            return res.status(404).json({
                success: false,
                message:
                    "No student feedback submissions found for the selected filters.",
            });
        }

        const answerIdField = requiredField(
            Answers,
            ["id"],
            "answer ID"
        );

        const answerSubmissionField = requiredField(
            Answers,
            ["submission_id"],
            "answer submission ID"
        );

        const answerQuestionField = requiredField(
            Answers,
            ["question_id"],
            "answer question ID"
        );

        const answerTextField = getField(
            Answers,
            ["answer_text"]
        );

        const questionIds = report.questions.map(
            (question) => question.id
        );

        const answers = questionIds.length
            ? await Answers.findAll({
                where: {
                    [answerSubmissionField]: {
                        [Op.in]: submissionIds,
                    },
                    [answerQuestionField]: {
                        [Op.in]: questionIds,
                    },
                },
                raw: true,
            })
            : [];

        const answerIds = answers.map(
            (answer) => answer[answerIdField]
        );

        const answerOptionAnswerField = requiredField(
            AnswerOptions,
            ["answer_id"],
            "answer-option answer ID"
        );

        const answerOptionOptionField = requiredField(
            AnswerOptions,
            ["option_id"],
            "answer-option option ID"
        );

        const answerById = new Map(
            answers.map((answer) => [
                String(answer[answerIdField]),
                answer,
            ])
        );

        const selectedOptions = new Map();
        const textAnswers = new Map();

        const selectedRows = answerIds.length
            ? await AnswerOptions.findAll({
                where: {
                    [answerOptionAnswerField]: {
                        [Op.in]: answerIds,
                    },
                },
                raw: true,
            })
            : [];

        for (const row of selectedRows) {
            const answer = answerById.get(
                String(row[answerOptionAnswerField])
            );

            if (!answer) continue;

            const submissionId = String(
                answer[answerSubmissionField]
            );

            const questionId = String(
                answer[answerQuestionField]
            );

            const optionId = String(
                row[answerOptionOptionField]
            );

            const key = `${submissionId}_${questionId}`;

            if (!selectedOptions.has(key)) {
                selectedOptions.set(key, new Set());
            }

            selectedOptions.get(key).add(optionId);
        }

        for (const answer of answers) {
            const submissionId = String(
                answer[answerSubmissionField]
            );

            const questionId = String(
                answer[answerQuestionField]
            );

            const answerValue = answerTextField
                ? String(answer[answerTextField] ?? "").trim()
                : "";

            if (answerValue) {
                textAnswers.set(
                    `${submissionId}_${questionId}`,
                    answerValue
                );
            }
        }

        const school = await schoolDetails(sequelize);

        const doc = new PDFDocument({
            size: "A4",
            layout: "portrait",
            margins: {
                top: 20,
                bottom: 30,
                left: PAGE_MARGIN,
                right: PAGE_MARGIN,
            },
            bufferPages: true,
            compress: true,
            autoFirstPage: false,
        });

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="student-feedback-${filters.formId}.pdf"`
        );
        res.setHeader("Cache-Control", "no-store");

        doc.on("error", (error) => {
            console.error(
                "Student feedback PDF stream error:",
                error
            );

            if (!res.destroyed) {
                if (!res.headersSent) {
                    next(error);
                } else {
                    res.destroy(error);
                }
            }
        });

        doc.pipe(res);

        const PAGE_HEIGHT = 841.89; // A4 portrait, points
        const pageBottom = PAGE_HEIGHT - BOTTOM_MARGIN - 30;

        // Create a separate page for each submission.
        for (
            let studentIndex = 0;
            studentIndex < submissions.length;
            studentIndex++
        ) {
            const submission = submissions[studentIndex];

            // Every submission starts on a fresh A4 portrait page.
            doc.addPage({
                size: "A4",
                layout: "portrait",
                margins: {
                    top: 20,
                    bottom: 30,
                    left: PAGE_MARGIN,
                    right: PAGE_MARGIN,
                },
            });

            // Repeat heading and assignment details on every student's page.
            const studentReport = {
                ...report,
                totalResponded: 1,
            };

            let y = drawHeader(
                doc,
                studentReport,
                filters,
                school,
                academicYearName
            );

            for (
                let questionIndex = 0;
                questionIndex < report.questions.length;
                questionIndex++
            ) {
                const question = report.questions[questionIndex];

                const key =
                    `${submission[submissionIdField]}_${question.id}`;

                // Prepare only this submission's selected options.
                const selectedForStudent = new Map();

                const selectedSet = selectedOptions.get(key);

                if (selectedSet) {
                    selectedForStudent.set(
                        String(question.id),
                        selectedSet
                    );
                }

                // Prepare only this submission's text answer.
                const textForStudent = new Map();

                if (textAnswers.has(key)) {
                    textForStudent.set(
                        String(question.id),
                        textAnswers.get(key)
                    );
                }

                // Keep the existing question renderer and its arguments.
                y = drawStudentQuestion(
                    doc,
                    question,
                    questionIndex,
                    y,
                    selectedForStudent,
                    textForStudent
                );

                // If questions overflow, continue on another page.
                // The continuation page also gets the report heading.
                if (y > pageBottom) {
                    doc.addPage({
                        size: "A4",
                        layout: "portrait",
                        margins: {
                            top: 20,
                            bottom: 30,
                            left: PAGE_MARGIN,
                            right: PAGE_MARGIN,
                        },
                    });

                    y = drawHeader(
                        doc,
                        studentReport,
                        filters,
                        school,
                        academicYearName
                    );
                }
            }

            if (!report.questions.length) {
                y = ensureSpace(doc, y, 30);

                doc.font("Helvetica")
                    .fontSize(9)
                    .fillColor("#334155")
                    .text(
                        "No questions found for this feedback assignment.",
                        PAGE_MARGIN,
                        y,
                        {
                            width:
                                doc.page.width - PAGE_MARGIN * 2,
                        }
                    );
            }
        }

        // Number every page after all student pages have been generated.
        drawPageFooters(doc);

        doc.end();
    } catch (error) {
        console.error("Student feedback PDF error:", {
            message: error.message,
            sqlMessage: error.original?.sqlMessage,
            code: error.original?.code,
        });

        if (res.headersSent) {
            if (!res.destroyed) {
                res.destroy(error);
            }
            return;
        }

        return res.status(error.status || 500).json({
            success: false,
            message:
                error.message ||
                "Failed to generate student feedback PDF.",
        });
    }
};

// Add a footer with the correct total page count.
const drawPageFooters = (doc) => {
    const range = doc.bufferedPageRange();
    const pageCount = range.count;

    for (
        let i = range.start;
        i < range.start + range.count;
        i++
    ) {
        doc.switchToPage(i);

        const margin = PAGE_MARGIN;
        const pageWidth = doc.page.width;
        const pageHeight = doc.page.height;
        const contentWidth = pageWidth - margin * 2;

        // Fixed footer position inside the current page.
        const footerY = pageHeight - 24;

        doc.save();

        // Prevent footer text from flowing outside the page.
        doc.font("Helvetica-Bold")
            .fontSize(7)
            .fillColor("#64748B");

        // Footer separator line.
        doc.moveTo(margin, footerY - 5)
            .lineTo(pageWidth - margin, footerY - 5)
            .lineWidth(0.5)
            .strokeColor("#CBD5E1")
            .stroke();

        // Left side.
        doc.text(
            "Feedback Response Report",
            margin,
            footerY,
            {
                width: contentWidth / 2,
                height: 10,
                lineBreak: false,
                ellipsis: true,
            }
        );

        // Right side.
        doc.text(
            `Page ${i + 1} of ${pageCount}`,
            margin + contentWidth / 2,
            footerY,
            {
                width: contentWidth / 2,
                height: 10,
                align: "right",
                lineBreak: false,
            }
        );

        doc.restore();
    }
};

export const downloadFeedbackReportPDF = async (req, res, next ) => {
    try {
        const {
            form_id,
            class_id,
            division_id,
            subject_id,
            teacher_id,
            format = "pdf",
        } = req.query;

        // Validate required filters.
        if (!form_id) {
            return res.status(400).json({
                success: false,
                message: "form_id is required.",
            });
        }

        if (
            !Number.isSafeInteger(Number(form_id)) ||
            Number(form_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid form_id.",
            });
        }

        if (String(format).toLowerCase() !== "pdf") {
            return res.status(400).json({
                success: false,
                message: "Only PDF format is supported.",
            });
        }

        const academicYearId = getAcademicYearId(req);

        if (!academicYearId) {
            return res.status(400).json({
                success: false,
                message:
                    "Academic year not found in session.",
            });
        }

        // Initialize models for the selected academic year.
        const sequelize = await getDB(academicYearId);
        const models = initModels(sequelize);

        const requiredModels = [
            "FeedbackForms",
            "FeedbackQueAssignmentSettings",
            "FeedbackSubmissions",
            "FeedbackAnswers",
            "FeedbackAnswerOptions",
            "FeedbackQuestions",
            "FeedbackOptions",
            "Class",
            "Division",
            "Subject",
            "Users",
            "AcademicYear",
        ];

        const missing = requiredModels.filter(
            (name) => !models[name]
        );

        if (missing.length) {
            throw new Error(
                `Models not registered in initModels(): ${missing.join(", ")}`
            );
        }

        const academicYearRecord =
            await models.AcademicYear.findByPk(
                academicYearId,
                {
                    attributes: ["academic_year_name"],
                    raw: true,
                }
            );

        const academicYearName =
            academicYearRecord?.academic_year_name || "-";

        const filters = {
            formId: Number(form_id),
            classId: class_id,
            divisionId: division_id,
            teacherId: teacher_id || null,
            subjectId: subject_id || null,
        };

        const report = await getReportData(
            models,
            filters
        );

        // Sort questions by configured order.
        const questionOrderField = getField(
            models.FeedbackQuestions,
            ["order_by"]
        );

        if (questionOrderField && Array.isArray(report.questions)) {
            report.questions = [...report.questions].sort((a, b) => {
                const orderA = Number(a[questionOrderField] ?? 0);
                const orderB = Number(b[questionOrderField] ?? 0);

                return orderA - orderB || Number(a.id) - Number(b.id);
            });
        }

        // Load school information from the active database.
        const school = await schoolDetails(sequelize);

        const doc = new PDFDocument({
            size: "A4",
            layout: "portrait",
            margins: {
                top: 20,
                bottom: 30,
                left: PAGE_MARGIN,
                right: PAGE_MARGIN,
            },
            bufferPages: true,
            compress: true,
        });

        const filename =
            `feedback-report-${filters.formId}.pdf`;

        res.setHeader(
            "Content-Type",
            "application/pdf"
        );

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${filename}"`
        );

        res.setHeader(
            "Cache-Control",
            "no-store"
        );

        doc.on("error", (error) => {
            console.error(
                "PDF document stream error:",
                error
            );

            if (!res.destroyed) {
                if (!res.headersSent) {
                    next(error);
                } else {
                    res.destroy(error);
                }
            }
        });

        res.on("error", (error) => {
            console.error(
                "PDF response stream error:",
                error.message
            );
        });

        doc.pipe(res);

        // Draw the report header on the first page.
        let y = drawHeader(
            doc,
            report,
            filters,
            school,
            academicYearName
        );

        // Draw questions without tables.
        for (
            let i = 0;
            i < report.questions.length;
            i++
        ) {
            y = drawQuestion(
                doc,
                report.questions[i],
                i,
                y
            );
        }

        // Display a message if the assignment has no questions.
        if (!report.questions.length) {
            y = ensureSpace(doc, y, 30);

            doc.font("Helvetica-Bold")
                .fontSize(9)
                .fillColor("#475569")
                .text(
                    "No questions found for this feedback assignment.",
                    PAGE_MARGIN,
                    y,
                    {
                        width:
                            doc.page.width -
                            PAGE_MARGIN * 2,
                    }
                );
        }

        // Add accurate page numbering after all pages are generated.
        drawPageFooters(doc);

        // Finalize and stream the PDF.
        doc.end();
    } catch (error) {
        console.error("Feedback report PDF error:", {
            message: error.message,
            sqlMessage: error.original?.sqlMessage,
            code: error.original?.code,
        });

        if (res.headersSent) {
            if (!res.destroyed) {
                res.destroy(error);
            }

            return;
        }

        return res.status(error.status || 500).json({
            success: false,
            message:
                error.message ||
                "Failed to generate feedback PDF.",
        });
    }
};

//Graphical Report
const GRAPH_COLORS = [
    "#4285F4",
    "#FFB83F",
    "#EA4335",
    "#0876A8",
    "#8E63CE",
    "#24A69A",
    "#E879A9",
    "#78909C",
    "#A3B83C",
    "#795548",
];

const getGraphColor = (index) =>
    GRAPH_COLORS[index % GRAPH_COLORS.length];

const GRAPH_FONT = "Helvetica";
const GRAPH_TITLE_FONT = "Helvetica-Bold";
const GRAPH_TITLE_SIZE = 9;
const GRAPH_LABEL_SIZE = 7;
const GRAPH_LEGEND_SIZE = 7;

const normalizeGraphOptions = (options) => {
    if (!Array.isArray(options)) return [];

    return options.map((option, index) => ({
        label:
            String(option?.label ?? "").trim() ||
            String(option?.text ?? "").trim() ||
            `Option ${index + 1}`,
        text: String(option?.text ?? "").trim(),

        count: Math.max(
            0,
            Number(option?.count) || 0
        ),
        color: getGraphColor(index),
    }));
};

const drawPieSlice = (
    doc,
    cx,
    cy,
    radius,
    startAngle,
    endAngle,
    color
) => {
    const toRadians = (degrees) =>
        (degrees * Math.PI) / 180;

    const start = toRadians(startAngle);
    const end = toRadians(endAngle);

    doc.save();

    doc.moveTo(cx, cy);

    doc.lineTo(
        cx + radius * Math.cos(start),
        cy + radius * Math.sin(start)
    );

    // Draw a smooth arc using small line segments.
    const totalAngle = endAngle - startAngle;
    const segments = Math.max(
        2,
        Math.ceil(Math.abs(totalAngle) / 5)
    );

    for (let i = 1; i <= segments; i++) {
        const angle =
            start + (end - start) * (i / segments);

        doc.lineTo(
            cx + radius * Math.cos(angle),
            cy + radius * Math.sin(angle)
        );
    }

    doc.closePath()
        .fillColor(color)
        .fill();

    // Thin white separators between pie slices.
    doc.lineWidth(0.7)
        .strokeColor("#FFFFFF")
        .stroke();

    doc.restore();
};


const drawFeedbackPieChart = (
    doc,
    options,
    x,
    y,
    width
) => {
    const data = normalizeGraphOptions(options);

    const total = data.reduce(
        (sum, item) => sum + item.count,
        0
    );

    const radius = 34;
    const chartHeight = 100;

    // Pie chart occupies the left side.
    const cx = x + width * 0.25;
    const cy = y + radius + 10;

    // Legend remains on the right.
    const legendX = x + width * 0.58;
    const legendWidth = width * 0.42 - 5;
    const legendLineHeight = 11;
    const legendY = y + 7;

    if (!data.length) {
        doc.font(GRAPH_FONT)
            .fontSize(8)
            .fillColor("#64748B")
            .text(
                "No options configured for this question.",
                x + 8,
                y + 18,
                {
                    width: width - 16,
                    align: "center",
                }
            );

        return 35;
    }

    // Draw the pie only when there are responses.
    if (total > 0) {
        let currentAngle = -90;

        const positiveOptions = data.filter(
            (item) => item.count > 0
        );

        const slices = [];

        positiveOptions.forEach((item) => {
            const sweep =
                (item.count / total) * 360;

            const middleAngle =
                currentAngle + sweep / 2;

            drawPieSlice(
                doc,
                cx,
                cy,
                radius,
                currentAngle,
                currentAngle + sweep,
                item.color
            );

            slices.push({
                ...item,
                middleAngle,
            });

            currentAngle += sweep;
        });

        // Calculate label positions on both sides of the pie.
        // Separate labels vertically to avoid overlapping counts.
        const labelGap = 14;
        const labelTop = y + 2;
        const labelBottom = y + 2 * radius + 28;

        const makeLabels = (side) => {
            const labels = slices
                .filter((item) => {
                    const radians =
                        item.middleAngle * Math.PI / 180;

                    return side === "right"
                        ? Math.cos(radians) >= 0
                        : Math.cos(radians) < 0;
                })
                .map((item) => {
                    const radians =
                        item.middleAngle * Math.PI / 180;

                    return {
                        ...item,
                        anchorX:
                            cx + Math.cos(radians) * (radius - 1),
                        anchorY:
                            cy + Math.sin(radians) * (radius - 1),
                        targetY:
                            cy + Math.sin(radians) * (radius + 17),
                    };
                })
                .sort((a, b) => a.targetY - b.targetY);

            // First pass: spread labels vertically.
            labels.forEach((item, index) => {
                item.labelY = Math.max(
                    item.targetY,
                    index === 0
                        ? labelTop
                        : labels[index - 1].labelY + labelGap
                );
            });

            // If the labels exceed the available space,
            // shift them upward while preserving separation.
            if (labels.length) {
                const last = labels[labels.length - 1];

                if (last.labelY > labelBottom) {
                    last.labelY = labelBottom;

                    for (
                        let i = labels.length - 2;
                        i >= 0;
                        i--
                    ) {
                        labels[i].labelY = Math.min(
                            labels[i].labelY,
                            labels[i + 1].labelY - labelGap
                        );
                    }
                }
            }

            return labels;
        };

        const leftLabels = makeLabels("left");
        const rightLabels = makeLabels("right");

        // Draw leader lines and response counts.
        const drawLabels = (labels, side) => {
            labels.forEach((item) => {
                const isRight = side === "right";

                const labelX = isRight
                    ? cx + radius + 5
                    : x + 2;

                const labelWidth = isRight
                    ? Math.max(
                        20,
                        legendX - labelX - 5
                    )
                    : Math.max(
                        20,
                        cx - radius - labelX - 7
                    );

                const lineEndX = isRight
                    ? labelX - 3
                    : labelX + labelWidth + 3;

                // Angular line from the slice to a horizontal leader.
                doc.save();

                doc.lineWidth(0.65)
                    .strokeColor("#333333")
                    .moveTo(item.anchorX, item.anchorY)
                    .lineTo(
                        isRight
                            ? cx + radius + 4
                            : cx - radius - 4,
                        item.labelY
                    )
                    .lineTo(lineEndX, item.labelY)
                    .stroke();

                doc.restore();

                // Count only; the legend identifies its option.
                doc.font(GRAPH_FONT)
                    .fontSize(8)
                    .fillColor("#222222")
                    .text(
                        String(item.count),
                        labelX,
                        item.labelY - 5,
                        {
                            width: labelWidth,
                            align: isRight ? "left" : "right",
                            lineBreak: false,
                            ellipsis: true,
                        }
                    );
            });
        };

        drawLabels(leftLabels, "left");
        drawLabels(rightLabels, "right");
    }

    // Legend: option labels, counts and percentages.
    data.forEach((item, index) => {
        const itemY =
            legendY + index * legendLineHeight;

        doc.save();

        doc.circle(
            legendX + 3,
            itemY + 4,
            3
        )
            .fillColor(item.color)
            .fill();

        doc.restore();

        const percentage = total > 0
            ? ((item.count / total) * 100).toFixed(1)
            : "0.0";

        const legendText =
            `${item.label} — ${item.text} — ` +
            `${item.count} (${percentage}%)`;

        doc.font(GRAPH_FONT)
            .fontSize(GRAPH_LEGEND_SIZE)
            .fillColor("#334155")
            .text(
                legendText,
                legendX + 10,
                itemY,
                {
                    width: legendWidth - 10,
                    height: legendLineHeight,
                    lineBreak: false,
                    ellipsis: true,
                }
            );
    });

    const legendHeight =
        data.length * legendLineHeight;

    // Preserve blank pie area when all counts are zero.
    if (total === 0) {
        return Math.max(
            chartHeight,
            legendHeight + 10
        );
    }

    return Math.max(
        chartHeight,
        legendHeight + 10
    );
};

const drawQuestionPieChart = (
    doc,
    question,
    index,
    initialY
) => {
    const margin = PAGE_MARGIN;
    const width = doc.page.width - margin * 2;
    const bottom = getPageBottom(doc);

    const isText =
        /text|textarea|descriptive|paragraph/i.test(
            String(question.type || "")
        );

    const title =
        `Q${index + 1}. ${text(question.question)}`;

    doc.font(GRAPH_TITLE_FONT)
        .fontSize(GRAPH_TITLE_SIZE);

    const titleHeight = doc.heightOfString(title, {
        width: width - 12,
        lineGap: 1,
    });

    let y = ensureSpace(
        doc,
        initialY,
        titleHeight + (isText ? 24 : 150)
    );

    // Question accent bar.
    doc.save();

    doc.fillColor("#17365D")
        .roundedRect(
            margin,
            y + 1,
            3,
            Math.max(13, Math.min(titleHeight, 30)),
            1.5
        )
        .fill();

    doc.restore();

    // Question heading.
    doc.font(GRAPH_TITLE_FONT)
        .fontSize(GRAPH_TITLE_SIZE)
        .fillColor("#172033")
        .text(title, margin + 9, y, {
            width: width - 9,
            lineGap: 1,
        });

    y = doc.y + 3;

    if (isText) {
        // Text questions display counts only, without a pie chart.
        const responseLabel =
            `Written responses: ${number(question.textCount)}`;

        doc.font(GRAPH_TITLE_FONT)
            .fontSize(8)
            .fillColor("#475569")
            .text(responseLabel, margin + 9, y, {
                width: width - 9,
            });

        y = doc.y + 5;
    } else {
        const options = normalizeGraphOptions(
            question.options
        );

        if (!options.length) {
            doc.font(GRAPH_FONT)
                .fontSize(8)
                .fillColor("#64748B")
                .text(
                    "No options configured for this question.",
                    margin + 9,
                    y + 5,
                    {
                        width: width - 18,
                    }
                );

            y += 22;
        } else {
            // 1. Display option names and response counts first,
            // matching the existing drawQuestion layout.
            options.forEach((option, optionIndex) => {
                const optionName = [
                    option.label,
                    option.text,
                ]
                    .map((value) =>
                        String(value ?? "").trim()
                    )
                    .filter(Boolean)
                    .join(" - ") ||
                    `Option ${optionIndex + 1}`;

                const line =
                    `•  ${optionName}   ` +
                    `(${number(option.count)} responses)`;

                doc.font(GRAPH_TITLE_FONT)
                    .fontSize(8);

                const lineHeight = doc.heightOfString(
                    line,
                    {
                        width: width - 18,
                        lineGap: 1,
                    }
                );

                if (y + lineHeight + 2 > bottom) {
                    y = addContentPage(doc);

                    doc.font(GRAPH_TITLE_FONT)
                        .fontSize(7)
                        .fillColor("#64748B")
                        .text(
                            `Q${index + 1} continued`,
                            margin + 9,
                            y
                        );

                    y = doc.y + 3;
                }

                doc.font(GRAPH_TITLE_FONT)
                    .fontSize(8)
                    .fillColor("#334155")
                    .text(line, margin + 9, y, {
                        width: width - 18,
                        lineGap: 1,
                    });

                y = doc.y + 1.5;
            });

            y += 5;

            // 2. Draw the pie chart and legend after the options.
            // The pie-chart helper keeps the legend on the right.
            const chartHeight = drawFeedbackPieChart(
                doc,
                options,
                margin + 9,
                y,
                width - 18
            );

            y += chartHeight + 4;
        }
    }

    // Compact question separator.
    const currentBottom = getPageBottom(doc);

    if (y + 5 < currentBottom) {
        doc.save();

        doc.lineWidth(0.35)
            .strokeColor("#E2E8F0")
            .moveTo(margin + 9, y)
            .lineTo(doc.page.width - margin, y)
            .stroke();

        doc.restore();
    }

    return y + 6;
};

export const downloadGraphicalFeedbackReport = async (
    req,
    res,
    next
) => {
    try {
        const {
            form_id,
            class_id,
            division_id,
            subject_id,
            teacher_id,
            format = "pdf",
        } = req.query;

        // Validate required filters.
        if (!form_id) {
            return res.status(400).json({
                success: false,
                message: "form_id is required.",
            });
        }

        if (
            !Number.isSafeInteger(Number(form_id)) ||
            Number(form_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid form_id.",
            });
        }

        if (
            String(format).toLowerCase() !== "pdf"
        ) {
            return res.status(400).json({
                success: false,
                message: "Only PDF format is supported.",
            });
        }

        // Academic year.
        const academicYearId = getAcademicYearId(req);

        if (!academicYearId) {
            return res.status(400).json({
                success: false,
                message:
                    "Academic year not found in session.",
            });
        }

        // Initialize academic-year-specific models.
        const sequelize = await getDB(
            academicYearId
        );

        const models = initModels(sequelize);

        const requiredModels = [
            "FeedbackForms",
            "FeedbackQueAssignmentSettings",
            "FeedbackSubmissions",
            "FeedbackAnswers",
            "FeedbackAnswerOptions",
            "FeedbackQuestions",
            "FeedbackOptions",
            "Class",
            "Division",
            "Subject",
            "Users",
            "AcademicYear",
        ];

        const missing = requiredModels.filter(
            (name) => !models[name]
        );

        if (missing.length) {
            throw new Error(
                `Models not registered in initModels(): ${missing.join(", ")}`
            );
        }

        // Academic-year name.
        const academicYearRecord =
            await models.AcademicYear.findByPk(
                academicYearId,
                {
                    attributes: [
                        "academic_year_name",
                    ],
                    raw: true,
                }
            );

        const academicYearName =
            academicYearRecord?.academic_year_name ||
            "-";

        // Preserve existing report filters.
        const filters = {
            formId: Number(form_id),
            classId: class_id,
            divisionId: division_id,
            teacherId: teacher_id || null,
            subjectId: subject_id || null,
        };

        // Fetch report data.
        const report = await getReportData(
            models,
            filters
        );

        if (
            !report ||
            !Array.isArray(report.questions)
        ) {
            throw new Error(
                "Invalid feedback report data returned by getReportData()."
            );
        }

        // Sort questions by configured order, then by ID.
        const questionOrderField = getField(
            models.FeedbackQuestions,
            ["order_by"]
        );

        report.questions = [
            ...report.questions,
        ];

        if (questionOrderField) {
            report.questions.sort((a, b) => {
                const orderA = Number(
                    a[questionOrderField] ?? 0
                );

                const orderB = Number(
                    b[questionOrderField] ?? 0
                );

                return (
                    orderA - orderB ||
                    Number(a.id || 0) -
                        Number(b.id || 0)
                );
            });
        } else {
            report.questions.sort((a, b) => (
                Number(a.id || 0) -
                Number(b.id || 0)
            ));
        }

        // School details.
        const school = await schoolDetails(
            sequelize
        );

        // Create the compact graphical PDF.
        const doc = new PDFDocument({
            size: "A4",
            layout: "portrait",
            margins: {
                top: 20,
                bottom: 30,
                left: PAGE_MARGIN,
                right: PAGE_MARGIN,
            },
            bufferPages: true,
            compress: true,
            autoFirstPage: true,
        });

        const filename =
            `graphical-feedback-report-${filters.formId}.pdf`;

        res.setHeader(
            "Content-Type",
            "application/pdf"
        );

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${filename}"`
        );

        res.setHeader(
            "Cache-Control",
            "no-store, no-cache, must-revalidate"
        );

        doc.on("error", (error) => {
            console.error(
                "Graphical feedback PDF stream error:",
                error
            );

            if (!res.destroyed) {
                if (!res.headersSent) {
                    next(error);
                } else {
                    res.destroy(error);
                }
            }
        });

        res.on("error", (error) => {
            console.error(
                "Graphical feedback response error:",
                error.message
            );
        });

        // Stream the PDF directly to the response.
        doc.pipe(res);

        // Preserve existing school header.
        let y = drawHeader(
            doc,
            report,
            filters,
            school,
            academicYearName
        );

        // Draw a compact graphical report for each question.
        for (
            let i = 0;
            i < report.questions.length;
            i++
        ) {
            if (res.destroyed) {
                doc.end();
                return;
            }

            y = drawQuestionPieChart(
                doc,
                report.questions[i],
                i,
                y
            );
        }

        // Handle reports without questions.
        if (
            report.questions.length === 0
        ) {
            y = ensureSpace(
                doc,
                y,
                30
            );

            doc.font("Helvetica-Bold")
                .fontSize(9)
                .fillColor("#475569")
                .text(
                    "No questions found for this feedback assignment.",
                    PAGE_MARGIN,
                    y,
                    {
                        width:
                            doc.page.width -
                            PAGE_MARGIN * 2,
                    }
                );
        }

        // Preserve existing page numbering and footers.
        drawPageFooters(doc);

        // Finalize the PDF.
        doc.end();
    } catch (error) {
        console.error(
            "Graphical feedback report error:",
            {
                message: error.message,
                sqlMessage:
                    error.original?.sqlMessage,
                code: error.original?.code,
            }
        );

        if (res.headersSent) {
            if (!res.destroyed) {
                res.destroy(error);
            }

            return;
        }

        return res.status(
            error.status || 500
        ).json({
            success: false,
            message:
                error.message ||
                "Failed to generate graphical feedback report.",
        });
    }
};

