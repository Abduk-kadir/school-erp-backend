
import { Op } from "sequelize";
import { getModel } from "../../utils/modelHelper.js";
import { handleError } from "../../utils/responseHandler.js";

function validateCategory(body = {}) {
    const category_name = String(body.category_name || "").trim();
    const order_by = body.order_by ?? 0;

    if (!category_name) {
        return "Category name is required.";
    }

    if (category_name.length > 100) {
        return "Category name cannot exceed 100 characters.";
    }

    if (
        order_by === "" ||
        !Number.isInteger(Number(order_by)) ||
        Number(order_by) < 0 ||
        Number(order_by) > 4294967295
    ) {
        return "Display order must be a valid non-negative integer.";
    }

    return null;
}

function validateId(value) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export const getFeedbackCategories = async (req, res) => {
    try {
        const FeedbackCategory = getModel(req, "FeedbackCategory");

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const size = Math.min(
            500,
            Math.max(1, parseInt(req.query.size, 10) || 10)
        );

        const search = String(req.query.search || "").trim();

        const allowedSortFields = [
            "id",
            "category_name",
            "order_by"
        ];

        const requestedSort = String(
            req.query.sortField || "order_by"
        );

        const sortField = allowedSortFields.includes(requestedSort)
            ? requestedSort
            : "order_by";

        const sortOrder =
            String(req.query.sortOrder || "asc").toLowerCase() === "desc"
                ? "DESC"
                : "ASC";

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
            const searchConditions = [
                {
                    category_name: {
                        [Op.like]: `%${search}%`
                    }
                }
            ];

            if (/^\d+$/.test(search)) {
                const numericSearch = Number(search);

                if (Number.isSafeInteger(numericSearch)) {
                    searchConditions.push({ id: numericSearch });
                    searchConditions.push({ order_by: numericSearch });
                }
            }

            where[Op.or] = searchConditions;
        }

        if (
            filters.category_name &&
            String(filters.category_name).trim()
        ) {
            where.category_name = {
                [Op.like]: `%${String(filters.category_name).trim()}%`
            };
        }

        if (
            filters.order_by !== undefined &&
            String(filters.order_by).trim() !== ""
        ) {
            const orderBy = Number(filters.order_by);

            if (
                !Number.isInteger(orderBy) ||
                orderBy < 0 ||
                orderBy > 4294967295
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid display order filter."
                });
            }

            where.order_by = orderBy;
        }

        const { count, rows } =
            await FeedbackCategory.findAndCountAll({
                attributes: ["id", "category_name", "order_by"],
                where,
                order: [
                    [sortField, sortOrder],
                    ["id", "ASC"]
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
            "Unable to load feedback categories."
        );
    }
};

export const addFeedbackCategory = async (req, res) => {
    try {
        const validationError = validateCategory(req.body);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const FeedbackCategory = getModel(req, "FeedbackCategory");

        const category = await FeedbackCategory.create({
            category_name: String(req.body.category_name).trim(),
            order_by: Number(req.body.order_by ?? 0)
        });

        return res.status(201).json({
            success: true,
            message: "Feedback category added successfully.",
            data: category
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to add feedback category."
        );
    }
};

export const updateFeedbackCategory = async (req, res) => {
    try {
        const id = validateId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid feedback category ID."
            });
        }

        const validationError = validateCategory(req.body);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const FeedbackCategory = getModel(req, "FeedbackCategory");
        const category = await FeedbackCategory.findByPk(id);

        if (!category) {
            return res.status(404).json({
                success: false,
                message: "Feedback category not found."
            });
        }

        await category.update({
            category_name: String(req.body.category_name).trim(),
            order_by: Number(req.body.order_by ?? 0)
        });

        return res.status(200).json({
            success: true,
            message: "Feedback category updated successfully.",
            data: category
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to update feedback category."
        );
    }
};

export const deleteFeedbackCategory = async (req, res) => {
    try {
        const id = validateId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid feedback category ID."
            });
        }

        const FeedbackCategory = getModel(req, "FeedbackCategory");
        const category = await FeedbackCategory.findByPk(id);

        if (!category) {
            return res.status(404).json({
                success: false,
                message: "Feedback category not found."
            });
        }

        await category.destroy();

        return res.status(200).json({
            success: true,
            message: "Feedback category deleted successfully."
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to delete feedback category."
        );
    }
};
