import {
  Request,
  Response,
  NextFunction
} from "express";

import { z } from "zod";

import { idSchema, parseId, weightSchema } from "../utils/validation";
import {
  createChallan,
  updateChallan
} from "../services/challan.service";

const createChallanSchema = z.object({
  entryId: idSchema,

  truckNo: z
    .string()
    .trim()
    .min(1)
    .max(30),

  driverName: z
    .string()
    .trim()
    .min(1)
    .max(150),

  fromLocation: z
    .string()
    .trim()
    .min(1)
    .max(150),

  toLocation: z
    .string()
    .trim()
    .min(1)
    .max(150),

  creationDate: z
    .coerce
    .date()
    .optional()
});

export const createChallanController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {

  try {

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Unauthorized"
      });

      return;
    }

    const data =
      createChallanSchema.parse(req.body);

    const challan =
      await createChallan(
        req.user.id,
        data
      );

    res.status(201).json({
      success: true,
      message: "Challan created successfully",
      data: challan
    });

  } catch (error) {
    next(error);
  }
};

export const updateChallanSchema = z.object({
  truckNo: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .optional(),

  driverName: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .optional(),

  fromLocation: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .optional(),

  toLocation: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .optional(),

  items: z
    .array(
      z.object({
        productId: idSchema,

        weightKg: weightSchema
      })
    )
    .min(1)
    .optional()
});

export const updateChallanController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // --------------------------------------------------
    // 1. Validate authenticated user
    // --------------------------------------------------

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Unauthorized"
      });

      return;
    }

    // --------------------------------------------------
    // 2. Get challan ID from URL
    // --------------------------------------------------

    const challanId = parseId(req.params.id, "challan ID");

    // --------------------------------------------------
    // 3. Get retailer/user ID
    // --------------------------------------------------

    const retailerId = req.user.id;

    // --------------------------------------------------
    // 4. Validate request body using Zod
    // --------------------------------------------------

    const data = updateChallanSchema.parse(req.body);

    // --------------------------------------------------
    // 5. Update challan
    // --------------------------------------------------

    const updatedChallan = await updateChallan(
      challanId,
      retailerId,
      data
    );

    // --------------------------------------------------
    // 6. Response
    // --------------------------------------------------

    res.status(200).json({
      success: true,
      message: "Challan updated successfully",
      data: updatedChallan
    });

  } catch (error) {
    next(error);
  }
};