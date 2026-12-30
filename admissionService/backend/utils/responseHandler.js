
export function handleError(res, error, message) {
    console.error(`${message}:`, error);

    if (error.message === "ACADEMIC_YEAR_NOT_FOUND") {
        return res.status(400).json({
            success: false,
            message: "Academic year not found in session."
        });
    }

    if (error.name === "SequelizeUniqueConstraintError") {
        return res.status(409).json({
            success: false,
            message: "A record with these details already exists."
        });
    }

    if (error.name === "SequelizeForeignKeyConstraintError") {
        return res.status(409).json({
            success: false,
            message: "This record is referenced by another record."
        });
    }

    if (error.name === "SequelizeValidationError") {
        return res.status(400).json({
            success: false,
            message: error.errors?.[0]?.message ||
                "Invalid data provided."
        });
    }

    return res.status(error.statusCode || 500).json({
        success: false,
        message: error.statusCode
            ? error.message
            : message
    });
}
