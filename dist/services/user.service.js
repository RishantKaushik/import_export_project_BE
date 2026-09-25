"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateUserStatus = exports.updateUser = exports.getUserById = exports.getUsers = exports.createUser = void 0;
const database_1 = require("../config/database");
const password_1 = require("../utils/password");
const client_1 = require("@prisma/client");
const createUser = async (data) => {
    const existingUser = await database_1.prisma.user.findUnique({
        where: {
            username: data.username
        }
    });
    if (existingUser) {
        throw new Error("Username already exists");
    }
    const passwordHash = await (0, password_1.hashPassword)(data.password);
    return database_1.prisma.user.create({
        data: {
            name: data.name,
            username: data.username,
            passwordHash,
            role: client_1.UserRole.RETAILER,
            isActive: true
        },
        select: {
            id: true,
            name: true,
            username: true,
            role: true,
            isActive: true,
            createdAt: true,
            updatedAt: true
        }
    });
};
exports.createUser = createUser;
const getUsers = async () => {
    return database_1.prisma.user.findMany({
        orderBy: {
            createdAt: "desc"
        },
        select: {
            id: true,
            name: true,
            username: true,
            role: true,
            isActive: true,
            createdAt: true,
            updatedAt: true
        }
    });
};
exports.getUsers = getUsers;
const getUserById = async (id) => {
    return database_1.prisma.user.findUnique({
        where: {
            id
        },
        select: {
            id: true,
            name: true,
            username: true,
            role: true,
            isActive: true,
            createdAt: true,
            updatedAt: true
        }
    });
};
exports.getUserById = getUserById;
const updateUser = async (id, data) => {
    const user = await database_1.prisma.user.findUnique({
        where: { id }
    });
    if (!user) {
        throw new Error("User not found");
    }
    if (data.username &&
        data.username !== user.username) {
        const existingUser = await database_1.prisma.user.findUnique({
            where: {
                username: data.username
            }
        });
        if (existingUser) {
            throw new Error("Username already exists");
        }
    }
    const updateData = {};
    if (data.name !== undefined) {
        updateData.name = data.name;
    }
    if (data.username !== undefined) {
        updateData.username = data.username;
    }
    if (data.password !== undefined) {
        updateData.passwordHash =
            await (0, password_1.hashPassword)(data.password);
    }
    return database_1.prisma.user.update({
        where: {
            id
        },
        data: updateData,
        select: {
            id: true,
            name: true,
            username: true,
            role: true,
            isActive: true,
            createdAt: true,
            updatedAt: true
        }
    });
};
exports.updateUser = updateUser;
const updateUserStatus = async (id, isActive) => {
    const user = await database_1.prisma.user.findUnique({
        where: { id }
    });
    if (!user) {
        throw new Error("User not found");
    }
    return database_1.prisma.user.update({
        where: {
            id
        },
        data: {
            isActive
        },
        select: {
            id: true,
            name: true,
            username: true,
            role: true,
            isActive: true,
            updatedAt: true
        }
    });
};
exports.updateUserStatus = updateUserStatus;
