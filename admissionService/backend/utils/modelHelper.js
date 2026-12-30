
import { getDB } from "../config/db.js";
import { initModels } from "../models/index.js";
import { requireAcademicYearId } from "./academicYear.js";

export function getModels(req) {
    const academicYearId = requireAcademicYearId(req);
    const sequelize = getDB(academicYearId);

    return initModels(sequelize);
}

export function getModel(req, modelName) {
    const models = getModels(req);
    const model = models[modelName];

    if (!model) {
        throw new Error(
            `${modelName} model is not registered in initModels().`
        );
    }

    return model;
}
