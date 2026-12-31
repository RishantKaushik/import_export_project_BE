import {
  Request,
  Response,
  NextFunction
} from "express";

import { z } from "zod";

import {
  passwordSchema,
  usernameSchema
} from "../validators/user.validator";
import { optionalText, parseId } from "../utils/validation";

import {
  createUser,
  getUsers,
  getUserById,
  updateUser,
  updateUserStatus
} from "../services/user.service";

/** A field left blank is saved as empty (null). */
const retailerDetails = {
  retailerGstNo: optionalText(z.string().trim().max(50)),
  retailerShopName: optionalText(z.string().trim().max(200)),
  retailerLogoSlogan: optionalText(z.string().trim().max(500)),
  retailerOfficeAddress: optionalText(z.string().trim().max(500)),
  retailerMobileNo: optionalText(z.string().trim().max(20)),
  alternateNo: optionalText(z.string().trim().max(20)),
  retailerEmail: optionalText(
    z.string().trim().email("Enter a valid email address").max(255)
  ),
  retailerLogoUrl: optionalText(
    z
      .string()
      .trim()
      .url({
        protocol: /^https?$/,
        message: "Enter a valid logo URL starting with http:// or https://"
      })
      .max(2000)
  ),
  retailerQuote: optionalText(z.string().trim().max(1000)),
  retailerLegalTerm: optionalText(z.string().trim().max(5000))
};

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  username: usernameSchema,
  password: passwordSchema,
  ...retailerDetails
});

const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  // The full username rule is applied only when the username changes, so
  // that an older account can still be edited.
  username: z.string().trim().min(3).max(100).optional(),
  password: passwordSchema.optional(),
  ...retailerDetails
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
    const id = parseId(req.params.id, "user ID");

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
    const id = parseId(req.params.id, "user ID");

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
      const id = parseId(req.params.id, "user ID");

      const data =
        statusSchema.parse(req.body);

      const user =
        await updateUserStatus(
          id,
          data.isActive,
          req.user.id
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