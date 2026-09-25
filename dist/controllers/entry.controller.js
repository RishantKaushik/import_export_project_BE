"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateEntryController = exports.createEntryController = void 0;
const zod_1 = require("zod");
const entry_service_1 = require("../services/entry.service");
const createEntrySchema = zod_1.z.object({
    productId: zod_1.z
        .number()
        .int()
        .positive(),
    weightKg: zod_1.z
        .number()
        .positive()
        .max(999999),
    consignorName: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(150),
    consigneeName: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(150),
    consignorGstNo: zod_1.z
        .string()
        .trim()
        .max(20)
        .optional(),
    consigneeGstNo: zod_1.z
        .string()
        .trim()
        .max(20)
        .optional(),
    fromLocation: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(150),
    toLocation: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(150),
    eWayBillNo: zod_1.z
        .string()
        .trim()
        .max(50)
        .optional(),
    truckNo: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(30)
});
const createEntryController = async (req, res, next) => {
    try {
        const data = createEntrySchema.parse(req.body);
        // This should come from JWT middleware
        const retailerId = req.user.id;
        const entry = await (0, entry_service_1.createEntry)(retailerId, data);
        return res.status(201).json({
            success: true,
            message: "Entry created successfully",
            data: entry
        });
    }
    catch (error) {
        next(error);
    }
};
exports.createEntryController = createEntryController;
const updateEntrySchema = zod_1.z.object({
    productId: zod_1.z
        .number()
        .int()
        .positive()
        .optional(),
    weightKg: zod_1.z
        .number()
        .positive()
        .max(999999)
        .optional(),
    consignorName: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(150)
        .optional(),
    consigneeName: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(150)
        .optional(),
    consignorGstNo: zod_1.z
        .string()
        .trim()
        .max(20)
        .optional(),
    consigneeGstNo: zod_1.z
        .string()
        .trim()
        .max(20)
        .optional(),
    fromLocation: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(150)
        .optional(),
    toLocation: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(150)
        .optional(),
    eWayBillNo: zod_1.z
        .string()
        .trim()
        .max(50)
        .optional(),
    truckNo: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(30)
        .optional()
});
const updateEntryController = async (req, res, next) => {
    try {
        const entryId = Number(req.params.id);
        if (!Number.isInteger(entryId) ||
            entryId <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid entry ID"
            });
            return;
        }
        const data = updateEntrySchema.parse(req.body);
        const retailerId = req.user.id;
        const entry = await (0, entry_service_1.updateEntry)(entryId, retailerId, data);
        res.status(200).json({
            success: true,
            message: "Entry updated successfully",
            data: entry
        });
    }
    catch (error) {
        next(error);
    }
};
exports.updateEntryController = updateEntryController;
