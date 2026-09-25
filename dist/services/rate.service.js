"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveRate = exports.getRates = exports.createRate = void 0;
const database_1 = require("../config/database");
const createRate = async (data) => {
    const product = await database_1.prisma.product.findUnique({
        where: {
            id: data.productId
        }
    });
    if (!product) {
        throw new Error("Product not found");
    }
    if (!product.isActive) {
        throw new Error("Cannot create rate for inactive product");
    }
    // Deactivate the currently active rate.
    await database_1.prisma.rate.updateMany({
        where: {
            productId: data.productId,
            isActive: true
        },
        data: {
            isActive: false,
            effectiveTo: new Date()
        }
    });
    return database_1.prisma.rate.create({
        data: {
            productId: data.productId,
            ratePerKg: data.ratePerKg,
            effectiveFrom: new Date(),
            isActive: true
        },
        include: {
            product: {
                select: {
                    id: true,
                    name: true,
                    code: true
                }
            }
        }
    });
};
exports.createRate = createRate;
const getRates = async (productId) => {
    return database_1.prisma.rate.findMany({
        where: productId
            ? {
                productId
            }
            : undefined,
        orderBy: {
            effectiveFrom: "desc"
        },
        include: {
            product: {
                select: {
                    id: true,
                    name: true,
                    code: true
                }
            }
        }
    });
};
exports.getRates = getRates;
const getActiveRate = async (productId) => {
    return database_1.prisma.rate.findFirst({
        where: {
            productId,
            isActive: true
        },
        orderBy: {
            effectiveFrom: "desc"
        }
    });
};
exports.getActiveRate = getActiveRate;
