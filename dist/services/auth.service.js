"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = void 0;
const database_1 = require("../config/database");
const password_1 = require("../utils/password");
const jwt_1 = require("../utils/jwt");
const login = async (username, password) => {
    const user = await database_1.prisma.user.findUnique({
        where: {
            username
        }
    });
    if (!user) {
        throw new Error("Invalid username or password");
    }
    if (!user.isActive) {
        throw new Error("User account is disabled");
    }
    const validPassword = await (0, password_1.comparePassword)(password, user.passwordHash);
    if (!validPassword) {
        throw new Error("Invalid username or password");
    }
    const accessToken = (0, jwt_1.generateToken)({
        userId: user.id,
        role: user.role
    });
    return {
        accessToken,
        user: {
            id: user.id,
            name: user.name,
            username: user.username,
            role: user.role
        }
    };
};
exports.login = login;
