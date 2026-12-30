import { QueryTypes } from "sequelize";

export async function schoolDetails(sequelize) {
    try {
        let result = await sequelize.query(
            "SELECT * FROM `tbl_school_class_wise_details` LIMIT 1",
            {
                type: QueryTypes.SELECT,
            }
        );
        if (result.length > 0) {
            return result[0];
        }
        result = await sequelize.query(
            "SELECT * FROM `tbl_school` LIMIT 1",
            {
                type: QueryTypes.SELECT,
            }
        );
        return result.length > 0 ? result[0] : null;
    } catch (error) {
        console.error("schoolDetails error:", error);
        throw error;
    }
}