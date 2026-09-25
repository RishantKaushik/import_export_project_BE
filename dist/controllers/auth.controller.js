"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.meController = exports.loginController = void 0;
const zod_1 = require("zod");
const auth_service_1 = require("../services/auth.service");
const database_1 = require("../config/database");
const loginSchema = zod_1.z.object({
    username: zod_1.z.string().min(1),
    password: zod_1.z.string().min(1)
});
const loginController = async (req, res, next) => {
    try {
        const data = loginSchema.parse(req.body);
        const result = await (0, auth_service_1.login)(data.username, data.password);
        res.status(200).json({
            success: true,
            data: result
        });
    }
    catch (error) {
        next(error);
    }
};
exports.loginController = loginController;
const meController = async (req, res, next) => {
    try {
        if (!req.user) {
            res.status(401).json({
                success: false,
                message: "Authentication required"
            });
            return;
        }
        const user = await database_1.prisma.user.findUnique({
            where: {
                id: req.user.id
            },
            select: {
                id: true,
                name: true,
                username: true,
                role: true,
                isActive: true,
                createdAt: true
            }
        });
        if (!user) {
            res.status(404).json({
                success: false,
                message: "User not found"
            });
            return;
        }
        if (!user.isActive) {
            res.status(401).json({
                success: false,
                message: "User account is disabled"
            });
            return;
        }
        res.status(200).json({
            success: true,
            data: user
        });
    }
    catch (error) {
        next(error);
    }
};
exports.meController = meController;
