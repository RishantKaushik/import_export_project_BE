"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = __importDefault(require("./app"));
const database_1 = require("./config/database");
const env_1 = require("./config/env");
const startServer = async () => {
    try {
        await database_1.prisma.$connect();
        console.log("Database connected successfully");
        const server = app_1.default.listen(env_1.env.port, () => {
            console.log(`
========================================
 Import Export Project Backend
========================================

 Environment : ${env_1.env.nodeEnv}
 Port        : ${env_1.env.port}
 URL         : http://localhost:${env_1.env.port}

========================================
`);
        });
        const shutdown = async () => {
            console.log("Shutting down server...");
            server.close(async () => {
                await database_1.prisma.$disconnect();
                console.log("Server closed");
                process.exit(0);
            });
        };
        process.on("SIGTERM", shutdown);
        process.on("SIGINT", shutdown);
    }
    catch (error) {
        console.error("Failed to start server:", error);
        await database_1.prisma.$disconnect();
        process.exit(1);
    }
};
startServer();
