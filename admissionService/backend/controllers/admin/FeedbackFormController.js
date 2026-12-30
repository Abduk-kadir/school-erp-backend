
import { Op } from "sequelize";
import { getModel } from "../../utils/modelHelper.js";
import { handleError } from "../../utils/responseHandler.js";

const FEEDBACK_TYPES = [
    "Teacher",
    "Student",
    "Parent"
];

const FEEDBACK_STATUSES = [
    "draft",
    "published",
    "closed",
    "archived"
];

const SORT_FIELDS = [
    "id",
    "feedback_name",
    "feedback_type",
    "start_at",
    "end_at",
    "status",
    "number_of_que_per_page",
    "created_at",
    "updated_at"
];

function validateId(value) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validateFeedbackForm(body = {}) {
    const feedback_name = String(body.feedback_name || "").trim();
    const description =
        body.description == null || body.description === ""
            ? null
            : String(body.description).trim();

    const feedback_type = String(body.feedback_type || "");
    const status = String(body.status || "draft");
    const start_at = body.start_at || null;
    const end_at = body.end_at || null;
    const number_of_que_per_page = Number(
        body.number_of_que_per_page ?? 5
    );

    if (!feedback_name) {
        return { error: "Feedback name is required." };
    }

    if (feedback_name.length > 200) {
        return { error: "Feedback name cannot exceed 200 characters." };
    }

    if (!FEEDBACK_TYPES.includes(feedback_type)) {
        return { error: "Invalid feedback type." };
    }

    if (!FEEDBACK_STATUSES.includes(status)) {
        return { error: "Invalid feedback status." };
    }

    if (
        !Number.isInteger(number_of_que_per_page) ||
        number_of_que_per_page < 1 ||
        number_of_que_per_page > 65535
    ) {
        return {
            error: "Questions per page must be a positive whole number."
        };
    }

    const parsedStart = start_at ? new Date(start_at) : null;
    const parsedEnd = end_at ? new Date(end_at) : null;

    if (start_at && Number.isNaN(parsedStart.getTime())) {
        return { error: "Invalid start date and time." };
    }

    if (end_at && Number.isNaN(parsedEnd.getTime())) {
        return { error: "Invalid end date and time." };
    }

    if (parsedStart && parsedEnd && parsedEnd <= parsedStart) {
        return {
            error: "End date and time must be later than the start date and time."
        };
    }

    return {
        data: {
            feedback_name,
            description,
            feedback_type,
            start_at,
            end_at,
            status,
            number_of_que_per_page
        }
    };
}

function buildSearch(search) {
    const conditions = [
        { feedback_name: { [Op.like]: `%${search}%` } },
        { description: { [Op.like]: `%${search}%` } },
        { feedback_type: { [Op.like]: `%${search}%` } },
        { status: { [Op.like]: `%${search}%` } }
    ];

    const normalized = search
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "_");

    if (FEEDBACK_TYPES.includes(normalized)) {
        conditions.push({ feedback_type: normalized });
    }

    if (/^\d+$/.test(search)) {
        const numericValue = Number(search);

        if (Number.isSafeInteger(numericValue)) {
            conditions.push({ id: numericValue });
            conditions.push({
                number_of_que_per_page: numericValue
            });
        }
    }

    return conditions;
}

function buildFilters(filters) {
    const where = {};

    if (filters.feedback_name) {
        where.feedback_name = {
            [Op.like]: `%${String(filters.feedback_name).trim()}%`
        };
    }

    if (filters.feedback_type) {
        const input = String(filters.feedback_type)
            .trim()
            .toLowerCase()
            .replace(/\s+/g, "_");

        const typeAliases = {
            Teacher: "Teacher",
            Student: "Student",
            Parent: "Parent"
        };

        if (typeAliases[input]) {
            where.feedback_type = typeAliases[input];
        } else {
            where.feedback_type = {
                [Op.like]: `%${String(filters.feedback_type).trim()}%`
            };
        }
    }

    if (filters.status) {
        const status = String(filters.status).trim().toLowerCase();

        if (FEEDBACK_STATUSES.includes(status)) {
            where.status = status;
        } else {
            where.status = {
                [Op.like]: `%${status}%`
            };
        }
    }

    if (
        filters.number_of_que_per_page !== undefined &&
        String(filters.number_of_que_per_page).trim() !== ""
    ) {
        const count = Number(filters.number_of_que_per_page);

        if (
            !Number.isInteger(count) ||
            count < 1 ||
            count > 65535
        ) {
            throw new Error("Invalid questions-per-page filter.");
        }

        where.number_of_que_per_page = count;
    }

    return where;
}

export const getFeedbackForms = async (req, res) => {
    try {
        const FeedbackForms = getModel(req, "FeedbackForms");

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

        let where;

        try {
            where = buildFilters(filters);
        } catch (error) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        if (search) {
            where[Op.and] = [
                {
                    [Op.or]: buildSearch(search)
                }
            ];
        }

        const { count, rows } = await FeedbackForms.findAndCountAll({
            attributes: [
                "id",
                "feedback_name",
                "description",
                "feedback_type",
                "start_at",
                "end_at",
                "status",
                "number_of_que_per_page",
                "created_at",
                "updated_at"
            ],
            where,
            order: [
                [sortField, sortOrder],
                ["id", "DESC"]
            ],
            limit: size,
            offset: (page - 1) * size
        });

        return res.status(200).json({
            success: true,
            data: rows,
            total: count,
            page,
            size,
            totalPages: Math.ceil(count / size)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to load feedback forms."
        );
    }
};

export const addFeedbackForm = async (req, res) => {
    try {
        const validation = validateFeedbackForm(req.body);

        if (validation.error) {
            return res.status(400).json({
                success: false,
                message: validation.error
            });
        }

        const FeedbackForms = getModel(req, "FeedbackForms");
        const form = await FeedbackForms.create(validation.data);

        return res.status(201).json({
            success: true,
            message: "Feedback form created successfully.",
            data: form
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to create feedback form."
        );
    }
};

export const updateFeedbackForm = async (req, res) => {
    try {
        const id = validateId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid feedback form ID."
            });
        }

        const validation = validateFeedbackForm(req.body);

        if (validation.error) {
            return res.status(400).json({
                success: false,
                message: validation.error
            });
        }

        const FeedbackForms = getModel(req, "FeedbackForms");
        const form = await FeedbackForms.findByPk(id);

        if (!form) {
            return res.status(404).json({
                success: false,
                message: "Feedback form not found."
            });
        }

        await form.update(validation.data);

        return res.status(200).json({
            success: true,
            message: "Feedback form updated successfully.",
            data: form
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to update feedback form."
        );
    }
};

export const deleteFeedbackForm = async (req, res) => {
    try {
        const id = validateId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid feedback form ID."
            });
        }

        const FeedbackForms = getModel(req, "FeedbackForms");
        const form = await FeedbackForms.findByPk(id);

        if (!form) {
            return res.status(404).json({
                success: false,
                message: "Feedback form not found."
            });
        }

        await form.destroy();

        return res.status(200).json({
            success: true,
            message: "Feedback form deleted successfully."
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to delete feedback form. It may already be linked to feedback responses or assignments."
        );
    }
};
