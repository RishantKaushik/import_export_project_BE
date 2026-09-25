"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEntry = exports.updateEntry = void 0;
const database_1 = require("../config/database");
const updateEntry = async (entryId, retailerId, data) => {
    return database_1.prisma.$transaction(async (tx) => {
        const existingEntry = await tx.entry.findUnique({
            where: {
                id: entryId
            }
        });
        if (!existingEntry) {
            throw new Error("Entry not found");
        }
        // Retailer can update only their own entry
        if (existingEntry.retailerId !== retailerId) {
            throw new Error("You are not allowed to update this entry");
        }
        const productId = data.productId ??
            existingEntry.productId;
        const weightKg = data.weightKg ??
            Number(existingEntry.weightKg);
        const product = await tx.product.findUnique({
            where: {
                id: productId
            }
        });
        if (!product) {
            throw new Error("Product not found");
        }
        if (!product.isActive) {
            throw new Error("Product is inactive");
        }
        const rate = await tx.rate.findFirst({
            where: {
                productId,
                isActive: true
            },
            orderBy: {
                effectiveFrom: "desc"
            }
        });
        if (!rate) {
            throw new Error("No active rate configured for this product");
        }
        const totalAmount = weightKg * Number(rate.ratePerKg);
        const updatedEntry = await tx.entry.update({
            where: {
                id: entryId
            },
            data: {
                productId,
                weightKg,
                ratePerKg: rate.ratePerKg,
                totalAmount,
                ...(data.consignorName !== undefined && {
                    consignorName: data.consignorName
                }),
                ...(data.consigneeName !== undefined && {
                    consigneeName: data.consigneeName
                }),
                ...(data.consignorGstNo !== undefined && {
                    consignorGstNo: data.consignorGstNo
                }),
                ...(data.consigneeGstNo !== undefined && {
                    consigneeGstNo: data.consigneeGstNo
                }),
                ...(data.fromLocation !== undefined && {
                    fromLocation: data.fromLocation
                }),
                ...(data.toLocation !== undefined && {
                    toLocation: data.toLocation
                }),
                ...(data.eWayBillNo !== undefined && {
                    eWayBillNo: data.eWayBillNo
                }),
                ...(data.truckNo !== undefined && {
                    truckNo: data.truckNo
                })
            },
            include: {
                product: true
            }
        });
        return updatedEntry;
    });
};
exports.updateEntry = updateEntry;
const createEntry = async (retailerId, data) => {
    return database_1.prisma.$transaction(async (tx) => {
        // Verify retailer
        const retailer = await tx.user.findUnique({
            where: {
                id: retailerId
            }
        });
        if (!retailer) {
            throw new Error("Retailer not found");
        }
        if (!retailer.isActive) {
            throw new Error("Retailer account is inactive");
        }
        if (retailer.role !== "RETAILER") {
            throw new Error("Only retailers can create entries");
        }
        // Get active product
        const product = await tx.product.findUnique({
            where: {
                id: data.productId
            }
        });
        if (!product) {
            throw new Error("Product not found");
        }
        if (!product.isActive) {
            throw new Error("Product is inactive");
        }
        // Get current active rate
        const rate = await tx.rate.findFirst({
            where: {
                productId: data.productId,
                isActive: true
            },
            orderBy: {
                effectiveFrom: "desc"
            }
        });
        if (!rate) {
            throw new Error("No active rate configured for this product");
        }
        // Calculate total
        const totalAmount = data.weightKg * Number(rate.ratePerKg);
        // Generate receipt number
        const receiptNumber = `REC-${Date.now()}`;
        // Create entry
        const entry = await tx.entry.create({
            data: {
                receiptNumber,
                productId: product.id,
                retailerId,
                consignorName: data.consignorName,
                consigneeName: data.consigneeName,
                consignorGstNo: data.consignorGstNo,
                consigneeGstNo: data.consigneeGstNo,
                fromLocation: data.fromLocation,
                toLocation: data.toLocation,
                eWayBillNo: data.eWayBillNo,
                truckNo: data.truckNo,
                weightKg: data.weightKg,
                ratePerKg: rate.ratePerKg,
                totalAmount,
                createdAt: new Date()
            },
            include: {
                product: {
                    select: {
                        id: true,
                        name: true,
                        code: true
                    }
                },
                retailer: {
                    select: {
                        id: true,
                        name: true,
                        username: true
                    }
                }
            }
        });
        return entry;
    });
};
exports.createEntry = createEntry;
