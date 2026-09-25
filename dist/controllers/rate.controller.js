"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveRateController = exports.getRatesController = exports.createRateController = void 0;
const zod_1 = require("zod");
const rate_service_1 = require("../services/rate.service");
const createRateSchema = zod_1.z.object({
    productId: zod_1.z.number().int().positive(),
    ratePerKg: zod_1.z
        .number()
        .positive()
        .max(999999999)
});
const createRateController = async (req, res, next) => {
    try {
        const data = createRateSchema.parse(req.body);
        const rate = await (0, rate_service_1.createRate)(data);
        return res.status(201).json({
            success: true,
            message: "Rate configured successfully",
            data: rate
        });
    }
    catch (error) {
        next(error);
    }
};
exports.createRateController = createRateController;
const getRatesController = async (req, res, next) => {
    try {
        const productId = req.query.productId
            ? Number(req.query.productId)
            : undefined;
        if (productId !== undefined &&
            (!Number.isInteger(productId) ||
                productId <= 0)) {
            return res.status(400).json({
                success: false,
                message: "Invalid productId"
            });
        }
        const rates = await (0, rate_service_1.getRates)(productId);
        return res.status(200).json({
            success: true,
            data: rates
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getRatesController = getRatesController;
const getActiveRateController = async (req, res, next) => {
    try {
        const productId = Number(req.params.productId);
        if (!Number.isInteger(productId) ||
            productId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID"
            });
        }
        const rate = await (0, rate_service_1.getActiveRate)(productId);
        if (!rate) {
            return res.status(404).json({
                success: false,
                message: "No active rate configured for this product"
            });
        }
        return res.status(200).json({
            success: true,
            data: rate
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getActiveRateController = getActiveRateController;
