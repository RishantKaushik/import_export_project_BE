"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const authenticate = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader) {
            res.status(401).json({
                success: false,
                message: "Authorization token required"
            });
            return;
        }
        if (!authHeader.startsWith("Bearer ")) {
            res.status(401).json({
                success: false,
                message: "Invalid authorization format"
            });
            return;
        }
        const token = authHeader.substring(7);
        const secret = process.env.JWT_SECRET;
        if (!secret) {
            throw new Error("JWT_SECRET is not configured");
        }
        const payload = jsonwebtoken_1.default.verify(token, secret);
        req.user = {
            id: payload.userId,
            role: payload.role
        };
        next();
    }
    catch (error) {
        res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
        return;
    }
};
exports.authenticate = authenticate;
