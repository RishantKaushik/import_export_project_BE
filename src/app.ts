import express from "express";
import cors from "cors";
import helmet from "helmet";

import { env } from "./config/env";
import { router } from "./routes";
import { notFoundMiddleware } from "./middleware/not-found.middleware";
import { errorMiddleware } from "./middleware/error.middleware";

const app = express();

app.set("trust proxy", env.trustProxy);

app.use(helmet());

app.use(
  cors({
    // Without a list, every address is allowed, as before.
    origin: env.corsOrigins.length > 0 ? env.corsOrigins : true,
    credentials: true
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Weight Slip API is running"
  });
});

app.use("/api", router);

app.use(notFoundMiddleware);

app.use(errorMiddleware);

export default app;