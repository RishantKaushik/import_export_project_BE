"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateProductStatusController = exports.updateProductController = exports.getProductController = exports.getProductsController = exports.createProductController = void 0;
const zod_1 = require("zod");
const product_service_1 = require("../services/product.service");
const createProductSchema = zod_1.z.object({
    name: zod_1.z
        .string()
        .trim()
        .min(2)
        .max(100),
    ratePerKg: zod_1.z
        .number()
        .positive()
        .max(999999999)
});
const updateProductSchema = zod_1.z.object({
    name: zod_1.z
        .string()
        .trim()
        .min(2)
        .max(100)
        .optional(),
    code: zod_1.z
        .string()
        .trim()
        .min(2)
        .max(30)
        .regex(/^[A-Z0-9_-]+$/, "Code must contain only uppercase letters, numbers, _ or -")
        .optional()
});
const statusSchema = zod_1.z.object({
    isActive: zod_1.z.boolean()
});
const createProductController = async (req, res, next) => {
    try {
        const data = createProductSchema.parse(req.body);
        const product = await (0, product_service_1.createProduct)(data);
        return res.status(201).json({
            success: true,
            message: "Product created successfully",
            data: product
        });
    }
    catch (error) {
        next(error);
    }
};
exports.createProductController = createProductController;
const getProductsController = async (_req, res, next) => {
    try {
        const products = await (0, product_service_1.getProducts)();
        return res.status(200).json({
            success: true,
            data: products
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getProductsController = getProductsController;
const getProductController = async (req, res, next) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID"
            });
        }
        const product = await (0, product_service_1.getProductById)(id);
        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }
        return res.status(200).json({
            success: true,
            data: product
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getProductController = getProductController;
const updateProductController = async (req, res, next) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID"
            });
        }
        const data = updateProductSchema.parse(req.body);
        const product = await (0, product_service_1.updateProduct)(id, data);
        return res.status(200).json({
            success: true,
            message: "Product updated successfully",
            data: product
        });
    }
    catch (error) {
        next(error);
    }
};
exports.updateProductController = updateProductController;
const updateProductStatusController = async (req, res, next) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID"
            });
        }
        const data = statusSchema.parse(req.body);
        const product = await (0, product_service_1.updateProductStatus)(id, data.isActive);
        return res.status(200).json({
            success: true,
            message: data.isActive
                ? "Product activated successfully"
                : "Product deactivated successfully",
            data: product
        });
    }
    catch (error) {
        next(error);
    }
};
exports.updateProductStatusController = updateProductStatusController;
