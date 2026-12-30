
import { Op } from "sequelize";
import { getModel } from "../../utils/modelHelper.js";
import { handleError } from "../../utils/responseHandler.js";

const QUESTION_TYPES = [
    "single_choice",
    "multiple_choice",
    "text"
];

const SORT_FIELDS = [
    "id",
    "question_text",
    "question_type",
    "category_id",
    "order_by",
    "is_compulsory"
];

const validateId = (value) => {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
};

function validateQuestion(body = {}) {
    const question_text = String(body.question_text || "").trim();
    const question_type = String(body.question_type || "");
    const category_id = Number(body.category_id);
    const order_by = Number(body.order_by ?? 0);
    const is_compulsory =
        body.is_compulsory === true ||
        body.is_compulsory === 1 ||
        body.is_compulsory === "1";

    const min_selections = Number(body.min_selections ?? 0);
    const max_selections = Number(body.max_selections ?? 0);
    const rawOptions = body.options ?? [];

    if (!question_text) {
        return { error: "Question text is required." };
    }

    if (!QUESTION_TYPES.includes(question_type)) {
        return { error: "Invalid question type." };
    }

    if (!Number.isSafeInteger(category_id) || category_id < 1) {
        return { error: "Please select a valid category." };
    }

    if (
        !Number.isInteger(order_by) ||
        order_by < 0 ||
        order_by > 4294967295
    ) {
        return { error: "Display order must be a non-negative integer." };
    }

    if (!Array.isArray(rawOptions)) {
        return { error: "Options must be provided as an array." };
    }

    let options = [];

    if (question_type === "text") {
        if (rawOptions.length > 0) {
            return {
                error: "Text questions must not contain choice options."
            };
        }
    } else {
        if (rawOptions.length < 2) {
            return {
                error: "Choice questions require at least two options."
            };
        }

        options = rawOptions.map((option, index) => ({
            opt_label: String.fromCharCode(65 + index),
            opt_text: String(option?.opt_text || "").trim(),
            option_order: index + 1,
            is_active: 1
        }));

        if (options.some((option) => !option.opt_text)) {
            return { error: "Every option must have option text." };
        }

        if (options.some((option) => option.opt_text.length > 500)) {
            return {
                error: "Option text cannot exceed 500 characters."
            };
        }

        const duplicateOptions = options
            .map((option) => option.opt_text.toLowerCase());

        if (new Set(duplicateOptions).size !== duplicateOptions.length) {
            return {
                error: "Duplicate option text is not allowed."
            };
        }

        if (question_type === "single_choice") {
            if (min_selections !== 1 || max_selections !== 1) {
                return {
                    error: "Single-choice questions must use minimum and maximum selections of 1."
                };
            }
        } else {
            if (
                !Number.isInteger(min_selections) ||
                !Number.isInteger(max_selections) ||
                min_selections < 1 ||
                max_selections < min_selections ||
                max_selections > options.length
            ) {
                return {
                    error: "Invalid minimum or maximum selections."
                };
            }
        }
    }

    return {
        data: {
            question: {
                category_id,
                question_text,
                question_type,
                is_compulsory: is_compulsory ? 1 : 0,
                order_by,
                min_selections: question_type === "text" ? 0 : min_selections,
                max_selections: question_type === "text" ? 0 : max_selections
            },
            options
        }
    };
}

async function getQuestionModels(req) {
    return {
        FeedbackQuestions: getModel(req, "FeedbackQuestions"),
        FeedbackOptions: getModel(req, "FeedbackOptions"),
        FeedbackCategory: getModel(req, "FeedbackCategory")
    };
}

export const getFeedbackQuestions = async (req, res) => {
    try {
        const {
            FeedbackQuestions,
            FeedbackOptions,
            FeedbackCategory
        } = await getQuestionModels(req);

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const size = Math.min(
            500,
            Math.max(1, parseInt(req.query.size, 10) || 10)
        );

        const search = String(req.query.search || "").trim();

        const requestedSort = String(req.query.sortField || "id");
        const sortField = SORT_FIELDS.includes(requestedSort)
            ? requestedSort
            : "id";

        const sortOrder =
            String(req.query.sortOrder || "desc").toLowerCase() === "asc"
                ? "ASC"
                : "DESC";

        let filters = {};

        try {
            filters =
                typeof req.query.filters === "string"
                    ? JSON.parse(req.query.filters || "{}")
                    : req.query.filters || {};
        } catch {
            return res.status(400).json({
                success: false,
                message: "Invalid filters format."
            });
        }

        if (
            !filters ||
            typeof filters !== "object" ||
            Array.isArray(filters)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid filters format."
            });
        }

        const where = {};

        if (search) {
            where[Op.or] = [
                { question_text: { [Op.like]: `%${search}%` } },
                { question_type: { [Op.like]: `%${search}%` } }
            ];

            if (/^\d+$/.test(search)) {
                const numericValue = Number(search);

                if (Number.isSafeInteger(numericValue)) {
                    where[Op.or].push({ id: numericValue });
                }
            }
        }

        if (filters.question_text) {
            where.question_text = {
                [Op.like]: `%${String(filters.question_text).trim()}%`
            };
        }

        if (filters.question_type) {
            const questionType = String(filters.question_type).trim();

            if (!QUESTION_TYPES.includes(questionType)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid question type filter."
                });
            }

            where.question_type = questionType;
        }

        if (
            filters.category_id !== undefined &&
            String(filters.category_id).trim() !== ""
        ) {
            const categoryId = Number(filters.category_id);

            if (!Number.isSafeInteger(categoryId) || categoryId < 1) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid category filter."
                });
            }

            where.category_id = categoryId;
        }

        const { count, rows } = await FeedbackQuestions.findAndCountAll({
            attributes: [
                "id",
                "category_id",
                "question_text",
                "question_type",
                "is_compulsory",
                "order_by",
                "min_selections",
                "max_selections"
            ],
            where,
            order: [
                [sortField, sortOrder],
                ["id", "DESC"]
            ],
            limit: size,
            offset: (page - 1) * size
        });

        const questionIds = rows.map((row) => row.id);
        const categoryIds = [
            ...new Set(rows.map((row) => Number(row.category_id)))
        ];

        const [options, categoryRows] = await Promise.all([
            questionIds.length
                ? FeedbackOptions.findAll({
                    attributes: [
                        "id",
                        "que_id",
                        "opt_label",
                        "opt_text",
                        "option_order",
                        "is_active"
                    ],
                    where: {
                        que_id: { [Op.in]: questionIds }
                    },
                    order: [
                        ["option_order", "ASC"],
                        ["id", "ASC"]
                    ]
                })
                : [],
            categoryIds.length
                ? FeedbackCategory.findAll({
                    attributes: ["id", "category_name"],
                    where: { id: { [Op.in]: categoryIds } }
                })
                : []
        ]);

        const optionsByQuestion = new Map();

        for (const option of options) {
            const key = String(option.que_id);

            if (!optionsByQuestion.has(key)) {
                optionsByQuestion.set(key, []);
            }

            optionsByQuestion.get(key).push(option);
        }

        const categoryMap = new Map(
            categoryRows.map((category) => [
                String(category.id),
                category.category_name
            ])
        );

        const data = rows.map((row) => {
            const item = row.toJSON();

            return {
                ...item,
                category_name:
                    categoryMap.get(String(item.category_id)) || "-",
                options: optionsByQuestion.get(String(item.id)) || []
            };
        });

        return res.status(200).json({
            success: true,
            data,
            total: count,
            page,
            size,
            totalPages: Math.ceil(count / size)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to load feedback questions."
        );
    }
};

export const addFeedbackQuestion = async (req, res) => {
    try {
        const validation = validateQuestion(req.body);

        if (validation.error) {
            return res.status(400).json({
                success: false,
                message: validation.error
            });
        }

        const {
            FeedbackQuestions,
            FeedbackOptions,
            FeedbackCategory
        } = await getQuestionModels(req);

        const category = await FeedbackCategory.findByPk(
            validation.data.question.category_id
        );

        if (!category) {
            return res.status(400).json({
                success: false,
                message: "Selected feedback category does not exist."
            });
        }

        const sequelize = FeedbackQuestions.sequelize;

        const result = await sequelize.transaction(async (transaction) => {
            const question = await FeedbackQuestions.create(
                validation.data.question,
                { transaction }
            );

            if (validation.data.options.length) {
                await FeedbackOptions.bulkCreate(
                    validation.data.options.map((option) => ({
                        ...option,
                        que_id: question.id
                    })),
                    { transaction }
                );
            }

            return question;
        });

        return res.status(201).json({
            success: true,
            message: "Feedback question and options saved successfully.",
            data: result
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to save feedback question and options."
        );
    }
};

export const updateFeedbackQuestion = async (req, res) => {
    try {
        const id = validateId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid feedback question ID."
            });
        }

        const validation = validateQuestion(req.body);

        if (validation.error) {
            return res.status(400).json({
                success: false,
                message: validation.error
            });
        }

        const {
            FeedbackQuestions,
            FeedbackOptions,
            FeedbackCategory
        } = await getQuestionModels(req);

        const existing = await FeedbackQuestions.findByPk(id);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Feedback question not found."
            });
        }

        const category = await FeedbackCategory.findByPk(
            validation.data.question.category_id
        );

        if (!category) {
            return res.status(400).json({
                success: false,
                message: "Selected feedback category does not exist."
            });
        }

        const sequelize = FeedbackQuestions.sequelize;

        await sequelize.transaction(async (transaction) => {
            await existing.update(
                validation.data.question,
                { transaction }
            );

            // Replacing options may be rejected by foreign keys if an option
            // is already referenced by a saved answer.
            await FeedbackOptions.destroy({
                where: { que_id: id },
                transaction
            });

            if (validation.data.options.length) {
                await FeedbackOptions.bulkCreate(
                    validation.data.options.map((option) => ({
                        ...option,
                        que_id: id
                    })),
                    { transaction }
                );
            }
        });

        const updatedQuestion = await FeedbackQuestions.findByPk(id);

        return res.status(200).json({
            success: true,
            message: "Feedback question and options updated successfully.",
            data: updatedQuestion
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to update feedback question and options."
        );
    }
};

export const deleteFeedbackQuestion = async (req, res) => {
    try {
        const id = validateId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid feedback question ID."
            });
        }

        const {
            FeedbackQuestions,
            FeedbackOptions
        } = await getQuestionModels(req);

        const question = await FeedbackQuestions.findByPk(id);

        if (!question) {
            return res.status(404).json({
                success: false,
                message: "Feedback question not found."
            });
        }

        await FeedbackQuestions.sequelize.transaction(async (transaction) => {
            await FeedbackOptions.destroy({
                where: { que_id: id },
                transaction
            });

            await question.destroy({ transaction });
        });

        return res.status(200).json({
            success: true,
            message: "Feedback question deleted successfully."
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to delete feedback question. It may already be assigned to a form or referenced by saved answers."
        );
    }
};
