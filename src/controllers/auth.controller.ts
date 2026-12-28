import {
  Request,
  Response,
  NextFunction
} from "express";

import { z } from "zod";

import { changePassword, login } from "../services/auth.service";
import { passwordSchema } from "../validators/user.validator";

import { prisma } from "../config/database";


const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
});


export const loginController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {

  try {

    const data =
      loginSchema.parse(req.body);

    const result =
      await login(
        data.username,
        data.password
      );

    res.status(200).json({
      success: true,
      data: result
    });

  } catch (error) {

    next(error);

  }
};


export const meController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {

  try {

    if (!req.user) {

      res.status(401).json({
        success: false,
        message: "Authentication required"
      });

      return;
    }


    const user =
      await prisma.user.findUnique({

        where: {
          id: req.user.id
        },

        select: {

          id: true,

          name: true,

          username: true,

          role: true,

          isActive: true,

          createdAt: true

        }

      });


    if (!user) {

      res.status(404).json({
        success: false,
        message: "User not found"
      });

      return;
    }


    if (!user.isActive) {

      res.status(401).json({
        success: false,
        message: "User account is disabled"
      });

      return;
    }


    res.status(200).json({

      success: true,

      data: user

    });

  } catch (error) {

    next(error);

  }
};

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: passwordSchema
});

export const changePasswordController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { currentPassword, newPassword } =
      changePasswordSchema.parse(req.body);

    await changePassword(
      req.user.id,
      currentPassword,
      newPassword
    );

    res.status(200).json({
      success: true,
      message: "Password changed successfully"
    });
  } catch (error) {
    next(error);
  }
};
