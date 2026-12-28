import {
  Request,
  Response,
  NextFunction
} from "express";

import { prisma } from "../config/database";
import { AppError } from "../utils/app-error";
import { verifyToken } from "../utils/jwt";

const readUserId = (token: string): number => {
  try {
    return verifyToken(token).userId;
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }
};

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new AppError(401, "Authorization token required");
    }

    if (!authHeader.startsWith("Bearer ")) {
      throw new AppError(401, "Invalid authorization format");
    }

    const userId = readUserId(authHeader.substring(7));

    // The token stays valid for a day, so the account is checked on every
    // request. Switching a user off or changing the role works at once.
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, isActive: true }
    });

    if (!user || !user.isActive) {
      throw new AppError(401, "Your account is no longer active");
    }

    req.user = { id: user.id, role: user.role };

    next();
  } catch (error) {
    next(error);
  }
};
