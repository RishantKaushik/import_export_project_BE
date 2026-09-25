import express from "express";
import cors from "cors";
import helmet from "helmet";

import { router } from "./routes";
import { notFoundMiddleware } from "./middleware/not-found.middleware";
import { errorMiddleware } from "./middleware/error.middleware";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: true,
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