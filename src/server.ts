import app from "./app";
import { prisma } from "./config/database";
import { env } from "./config/env";

const startServer = async () => {
  try {
    await prisma.$connect();

    console.log("Database connected successfully");

    const server = app.listen(env.port, () => {
      console.log(`
========================================
 Import Export Project Backend
========================================

 Environment : ${env.nodeEnv}
 Port        : ${env.port}
 URL         : http://localhost:${env.port}

========================================
`);
    });

    const shutdown = async () => {
      console.log("Shutting down server...");

      server.close(async () => {
        await prisma.$disconnect();

        console.log("Server closed");
        process.exit(0);
      });
    };

    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);

  } catch (error) {
    console.error("Failed to start server:", error);

    await prisma.$disconnect();

    process.exit(1);
  }
};

startServer();