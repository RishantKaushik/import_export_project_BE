"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateProductStatus = exports.updateProduct = exports.getProductById = exports.getProducts = exports.createProduct = void 0;
const database_1 = require("../config/database");
const createProduct = async (data) => {
    return database_1.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
            data: {
                name: data.name,
                code: "TEMP",
                isActive: true
            }
        });
        const code = `PRD-${String(product.id).padStart(6, "0")}`;
        const updatedProduct = await tx.product.update({
            where: {
                id: product.id
            },
            data: {
                code
            }
        });
        const rate = await tx.rate.create({
            data: {
                productId: product.id,
                ratePerKg: data.ratePerKg,
                effectiveFrom: new Date(),
                isActive: true
            }
        });
        return {
            ...updatedProduct,
            rate
        };
    });
};
exports.createProduct = createProduct;
const getProducts = async () => {
    return database_1.prisma.product.findMany({
        orderBy: {
            createdAt: "desc"
        }
    });
};
exports.getProducts = getProducts;
const getProductById = async (id) => {
    return database_1.prisma.product.findUnique({
        where: {
            id
        }
    });
};
exports.getProductById = getProductById;
const updateProduct = async (id, data) => {
    const product = await database_1.prisma.product.findUnique({
        where: {
            id
        }
    });
    if (!product) {
        throw new Error("Product not found");
    }
    if (data.code &&
        data.code !== product.code) {
        const existing = await database_1.prisma.product.findUnique({
            where: {
                code: data.code
            }
        });
        if (existing) {
            throw new Error("Product code already exists");
        }
    }
    return database_1.prisma.product.update({
        where: {
            id
        },
        data
    });
};
exports.updateProduct = updateProduct;
const updateProductStatus = async (id, isActive) => {
    const product = await database_1.prisma.product.findUnique({
        where: {
            id
        }
    });
    if (!product) {
        throw new Error("Product not found");
    }
    return database_1.prisma.product.update({
        where: {
            id
        },
        data: {
            isActive
        }
    });
};
exports.updateProductStatus = updateProductStatus;
