import {
  Request,
  Response,
  NextFunction
} from "express";

import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

import { AppError } from "../utils/app-error";

const describeError = (
  error: unknown
): { status: number; message: string; errors?: unknown } => {
  if (error instanceof AppError) {
    return { status: error.statusCode, message: error.message };
  }

  if (error instanceof ZodError) {
    const [first] = error.issues;
    const field = first?.path.join(".");

    return {
      status: 400,
      message: first
        ? `Validation failed: ${field ? `${field}: ` : ""}${first.message}`
        : "Validation failed",
      errors: error.issues
    };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return {
        status: 409,
        message: "A record with the same value already exists"
      };
    }

    if (error.code === "P2025") {
      return { status: 404, message: "Record not found" };
    }
  }

  // Errors raised by Express itself: broken JSON, body too large,
  // malformed URL.
  if (error instanceof Error && "status" in error) {
    const status = Number(error.status);

    if (status === 413) {
      return { status, message: "The request is too large" };
    }

    if (status >= 400 && status < 500) {
      return { status, message: "The request could not be read" };
    }
  }

  return { status: 500, message: "Internal server error" };
};

export const errorMiddleware = (
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) => {
  const { status, message, errors } = describeError(error);

  if (status >= 500) {
    console.error(`${req.method} ${req.path} failed:`, error);
  }

  return res.status(status).json({
    success: false,
    message,
    ...(errors ? { errors } : {})
  });
};
