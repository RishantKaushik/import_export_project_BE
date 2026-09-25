import {
  Request,
  Response,
  NextFunction
} from "express";

import { z } from "zod";

import {
  createUser,
  getUsers,
  getUserById,
  updateUser,
  updateUserStatus
} from "../services/user.service";

const createUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100),

  username: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(
      /^[a-zA-Z0-9_.-]+$/,
      "Username contains invalid characters"
    ),

  password: z
    .string()
    .min(8)
    .max(100),

retailerGstNo: z
  .string()
  .trim()
  .max(50)
  .optional(),

retailerShopName: z
  .string()
  .trim()
  .max(200)
  .optional(),

retailerLogoSlogan: z
  .string()
  .trim()
  .max(500)
  .optional(),

retailerOfficeAddress: z
  .string()
  .trim()
  .max(500)
  .optional(),

retailerMobileNo: z
  .string()
  .trim()
  .max(20)
  .optional(),

alternateNo: z
  .string()
  .trim()
  .max(20)
  .optional(),

retailerEmail: z
  .string()
  .trim()
  .email()
  .max(255)
  .optional(),

retailerLogoUrl: z
  .string()
  .trim()
  .url()
  .optional(),

retailerQuote: z
  .string()
  .trim()
  .max(1000)
  .optional(),

retailerLegalTerm: z
  .string()
  .trim()
  .max(5000)
  .optional(),
});

const updateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .optional(),

  username: z
    .string()
    .trim()
    .min(3)
    .max(100)
    .optional(),

  password: z
    .string()
    .min(6)
    .optional(),

  retailerGstNo: z
    .string()
    .trim()
    .max(50)
    .optional(),

  retailerShopName: z
    .string()
    .trim()
    .max(200)
    .optional(),

  retailerLogoSlogan: z
    .string()
    .trim()
    .max(500)
    .optional(),

  retailerOfficeAddress: z
    .string()
    .trim()
    .max(500)
    .optional(),

  retailerMobileNo: z
    .string()
    .trim()
    .max(20)
    .optional(),

  alternateNo: z
    .string()
    .trim()
    .max(20)
    .optional(),

  retailerEmail: z
    .string()
    .trim()
    .email()
    .max(255)
    .optional(),

  retailerLogoUrl: z
    .string()
    .trim()
    .url()
    .optional(),

  retailerQuote: z
    .string()
    .trim()
    .max(1000)
    .optional(),

  retailerLegalTerm: z
    .string()
    .trim()
    .max(5000)
    .optional()
});

const statusSchema = z.object({
  isActive: z.boolean()
});

export const createUserController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const data =
      createUserSchema.parse(req.body);

    const user = await createUser(data);

    return res.status(201).json({
      success: true,
      message: "Retailer created successfully",
      data: user
    });
  } catch (error) {
    next(error);
  }
};

export const getUsersController = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const users = await getUsers();

    return res.status(200).json({
      success: true,
      data: users
    });
  } catch (error) {
    next(error);
  }
};

export const getUserController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    const user = await getUserById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    const data =
      updateUserSchema.parse(req.body);

    const user = await updateUser(id, data);

    return res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: user
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserStatusController =
  async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid user ID"
        });
      }

      const data =
        statusSchema.parse(req.body);

      const user =
        await updateUserStatus(
          id,
          data.isActive
        );

      return res.status(200).json({
        success: true,
        message: data.isActive
          ? "User activated successfully"
          : "User deactivated successfully",
        data: user
      });
    } catch (error) {
      next(error);
    }
  };