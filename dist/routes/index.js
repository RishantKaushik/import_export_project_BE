"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.router = void 0;
const express_1 = require("express");
const auth_routes_1 = __importDefault(require("./auth.routes"));
const user_routes_1 = __importDefault(require("./user.routes"));
const product_routes_1 = __importDefault(require("./product.routes"));
const rate_routes_1 = __importDefault(require("./rate.routes"));
const entry_routes_1 = __importDefault(require("./entry.routes"));
exports.router = (0, express_1.Router)();
exports.router.get("/", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "Import Export Project API"
    });
});
exports.router.use("/auth", auth_routes_1.default);
exports.router.use("/users", user_routes_1.default);
exports.router.use("/products", product_routes_1.default);
exports.router.use("/rates", rate_routes_1.default);
exports.router.use("/entries", entry_routes_1.default);
