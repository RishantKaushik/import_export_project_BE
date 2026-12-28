import {
  Request,
  Response,
  NextFunction
} from "express";

import { z } from "zod";

import { idSchema, parseId, rateSchema } from "../utils/validation";

import {
  createRate,
  getRates,
  getActiveRate
} from "../services/rate.service";

const createRateSchema = z.object({
  productId: idSchema,
  ratePerKg: rateSchema
});

export const createRateController =
  async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const data =
        createRateSchema.parse(req.body);

      const rate =
        await createRate(data);

      return res.status(201).json({
        success: true,
        message: "Rate configured successfully",
        data: rate
      });
    } catch (error) {
      next(error);
    }
  };

export const getRatesController =
  async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const productId = req.query.productId
        ? parseId(req.query.productId, "productId")
        : undefined;

      const rates =
        await getRates(productId);

      return res.status(200).json({
        success: true,
        data: rates
      });
    } catch (error) {
      next(error);
    }
  };

export const getActiveRateController =
  async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const productId = parseId(req.params.productId, "product ID");

      const rate =
        await getActiveRate(productId);

      if (!rate) {
        return res.status(404).json({
          success: false,
          message:
            "No active rate configured for this product"
        });
      }

      return res.status(200).json({
        success: true,
        data: rate
      });
    } catch (error) {
      next(error);
    }
  };