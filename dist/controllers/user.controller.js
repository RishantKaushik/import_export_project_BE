"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateUserStatusController = exports.updateUserController = exports.getUserController = exports.getUsersController = exports.createUserController = void 0;
const zod_1 = require("zod");
const user_service_1 = require("../services/user.service");
const createUserSchema = zod_1.z.object({
    name: zod_1.z
        .string()
        .trim()
        .min(2)
        .max(100),
    username: zod_1.z
        .string()
        .trim()
        .min(3)
        .max(50)
        .regex(/^[a-zA-Z0-9_.-]+$/, "Username contains invalid characters"),
    password: zod_1.z
        .string()
        .min(8)
        .max(100)
});
const updateUserSchema = zod_1.z.object({
    name: zod_1.z
        .string()
        .trim()
        .min(2)
        .max(100)
        .optional(),
    username: zod_1.z
        .string()
        .trim()
        .min(3)
        .max(50)
        .regex(/^[a-zA-Z0-9_.-]+$/, "Username contains invalid characters")
        .optional(),
    password: zod_1.z
        .string()
        .min(8)
        .max(100)
        .optional()
});
const statusSchema = zod_1.z.object({
    isActive: zod_1.z.boolean()
});
const createUserController = async (req, res, next) => {
    try {
        const data = createUserSchema.parse(req.body);
        const user = await (0, user_service_1.createUser)(data);
        return res.status(201).json({
            success: true,
            message: "Retailer created successfully",
            data: user
        });
    }
    catch (error) {
        next(error);
    }
};
exports.createUserController = createUserController;
const getUsersController = async (_req, res, next) => {
    try {
        const users = await (0, user_service_1.getUsers)();
        return res.status(200).json({
            success: true,
            data: users
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getUsersController = getUsersController;
const getUserController = async (req, res, next) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }
        const user = await (0, user_service_1.getUserById)(id);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }
        return res.status(200).json({
            success: true,
            data: user
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getUserController = getUserController;
const updateUserController = async (req, res, next) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }
        const data = updateUserSchema.parse(req.body);
        const user = await (0, user_service_1.updateUser)(id, data);
        return res.status(200).json({
            success: true,
            message: "User updated successfully",
            data: user
        });
    }
    catch (error) {
        next(error);
    }
};
exports.updateUserController = updateUserController;
const updateUserStatusController = async (req, res, next) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }
        const data = statusSchema.parse(req.body);
        const user = await (0, user_service_1.updateUserStatus)(id, data.isActive);
        return res.status(200).json({
            success: true,
            message: data.isActive
                ? "User activated successfully"
                : "User deactivated successfully",
            data: user
        });
    }
    catch (error) {
        next(error);
    }
};
exports.updateUserStatusController = updateUserStatusController;
