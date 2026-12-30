
export function getAcademicYearId(req) {
    const academicYearId =
        req.session?.user?.user?.academic_year_id ??
        req.session?.user?.academic_year_id ??
        req.body?.academic_year_id ??
        req.query?.academic_year_id ??
        req.headers["x-academic-year-id"] ??
        null;

    if (
        academicYearId === null ||
        String(academicYearId).trim() === ""
    ) {
        return null;
    }

    return academicYearId;
}

export function requireAcademicYearId(req) {
    const academicYearId = getAcademicYearId(req);

    if (!academicYearId) {
        const error = new Error("ACADEMIC_YEAR_NOT_FOUND");
        error.statusCode = 400;
        throw error;
    }

    return academicYearId;
}
