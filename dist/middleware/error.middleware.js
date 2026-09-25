"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorMiddleware = void 0;
const zod_1 = require("zod");
const errorMiddleware = (error, _req, res, _next) => {
    console.error(error);
    if (error instanceof zod_1.ZodError) {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: error.issues
        });
    }
    if (error instanceof Error &&
        error.message === "Username already exists") {
        return res.status(409).json({
            success: false,
            message: error.message
        });
    }
    if (error instanceof Error &&
        error.message === "User not found") {
        return res.status(404).json({
            success: false,
            message: error.message
        });
    }
    if (error instanceof Error &&
        (error.message ===
            "Invalid username or password" ||
            error.message ===
                "User account is disabled")) {
        return res.status(401).json({
            success: false,
            message: error.message
        });
    }
    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
};
exports.errorMiddleware = errorMiddleware;
