import { Op, fn, col, where } from 'sequelize';
import { getDB } from '../../config/db.js';
import { initModels } from '../../models/index.js';

export const getStudentAcademicFees = async (req, res, next) => {
    res.json([]);
}