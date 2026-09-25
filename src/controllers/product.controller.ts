import {
  Request,
  Response,
  NextFunction
} from "express";

import { z } from "zod";
import {
  updateProductStatusSchema,
} from "../validators/product.validator";


import {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  updateProductStatus
} from "../services/product.service";

const createProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100),

  ratePerKg: z
    .number()
    .positive()
    .max(999999999)
});

const updateProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .optional(),

  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(
      /^[A-Z0-9_-]+$/,
      "Code must contain only uppercase letters, numbers, _ or -"
    )
    .optional()
});

const statusSchema = z.object({
  isActive: z.boolean()
});

export const createProductController =
  async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const data =
        createProductSchema.parse(req.body);

      const product =
        await createProduct(data);

      return res.status(201).json({
        success: true,
        message: "Product created successfully",
        data: product
      });
    } catch (error) {
      next(error);
    }
  };

export const getProductsController =
  async (
    _req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const products =
        await getProducts();

      return res.status(200).json({
        success: true,
        data: products
      });
    } catch (error) {
      next(error);
    }
  };

export const getProductController =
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
          message: "Invalid product ID"
        });
      }

      const product =
        await getProductById(id);

      if (!product) {
        return res.status(404).json({
          success: false,
          message: "Product not found"
        });
      }

      return res.status(200).json({
        success: true,
        data: product
      });
    } catch (error) {
      next(error);
    }
  };

export const updateProductController =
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
          message: "Invalid product ID"
        });
      }

      const data =
        updateProductSchema.parse(req.body);

      const product =
        await updateProduct(id, data);

      return res.status(200).json({
        success: true,
        message: "Product updated successfully",
        data: product
      });
    } catch (error) {
      next(error);
    }
  };

export const updateProductStatusController =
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
          message: "Invalid product ID"
        });
      }

      const data =
        statusSchema.parse(req.body);

      const product =
        await updateProductStatus(
          id,
          data.isActive
        );

      return res.status(200).json({
        success: true,
        message: data.isActive
          ? "Product activated successfully"
          : "Product deactivated successfully",
        data: product
      });
    } catch (error) {
      next(error);
    }
  };

  

  