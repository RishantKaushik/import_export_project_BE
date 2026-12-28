import {
  Request,
  Response,
  NextFunction
} from "express";
import {
  createEntry,
  updateEntry,
  getAllEntries,
  voidEntry,
  ENTRY_STATUSES,
  getEntryByReceiptNumber,
  getEntryByChallanId
} from "../services/entry.service";

import { z } from "zod";

import { idSchema, parseId, weightSchema } from "../utils/validation";
import { queryFlag } from "../utils/list";



/*
 * ============================================================
 * Common Entry Item Schema
 * ============================================================
 */



/*
 * ============================================================
 * Create Entry Schema
 * ============================================================
 */

const paymentTypeSchema = z.enum(["PAID", "TO_PAY"]).optional();

const entryItemSchema = z.object({
  productId: idSchema,

  weightKg: weightSchema
});

const createEntrySchema = z.object({
  items: z
    .array(
      z.object({
        productId: idSchema,

        weightKg: weightSchema
      })
    )
    .min(1, "At least one product item is required"),
  consignorName: z
    .string()
    .trim()
    .min(1, "Consignor name is required")
    .max(150),

  consigneeName: z
    .string()
    .trim()
    .min(1, "Consignee name is required")
    .max(150),

  consignorGstNo: z
    .string()
    .trim()
    .max(20)
    .optional(),

  consigneeGstNo: z
    .string()
    .trim()
    .max(20)
    .optional(),

  fromLocation: z
    .string()
    .trim()
    .min(1, "From location is required")
    .max(150),

  toLocation: z
    .string()
    .trim()
    .min(1, "To location is required")
    .max(150),

  eWayBillNo: z
    .string()
    .trim()
    .max(50)
    .optional(),

  truckNo: z
    .string()
    .trim()
    .min(1, "Truck number is required")
    .max(30),

  paymentType: paymentTypeSchema});

const updateEntrySchema = z.object({

  items: z
    .array(entryItemSchema)
    .min(1, "At least one product is required")
    .optional(),
  consignorName: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .optional(),

  consigneeName: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .optional(),

  consignorGstNo: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional(),

  consigneeGstNo: z
    .string()
    .trim()
    .max(20)
    .nullable()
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

  eWayBillNo: z
    .string()
    .trim()
    .max(50)
    .nullable()
    .optional(),

  truckNo: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .optional(),

  paymentType: paymentTypeSchema
});


const voidEntrySchema = z.object({
  reason: z
    .string({ error: "Enter a reason" })
    .trim()
    .min(1, "Enter a reason")
    .max(300)
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().max(1_000_000).default(1),
  limit: z.coerce.number().int().positive().default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(ENTRY_STATUSES).optional(),
  unassigned: queryFlag,
  uninvoiced: queryFlag,
  payer: z.string().trim().max(150).optional()
});

/*
 * ============================================================
 * CREATE ENTRY
 * ============================================================
 */

export const createEntryController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {

  try {

    const data =
      createEntrySchema.parse(
        req.body
      );

    const retailerId =
      req.user.id;

    const entry =
      await createEntry(
        retailerId,
        data
      );

    res.status(201).json({
      success: true,
      message:
        "Entry created successfully",
      data: entry
    });

  } catch (error) {

    next(error);

  }
};


/*
 * ============================================================
 * UPDATE ENTRY
 * ============================================================
 */

export const updateEntryController = async (
   req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {

  try {

    /*
     * Authentication check.
     */

    if (!req.user) {

      res.status(401).json({
        success: false,
        message: "Authentication required"
      });

      return;
    }


    /*
     * Validate Entry ID.
     */

    const entryId = parseId(req.params.id, "entry ID");


    /*
     * Validate request body.
     */

    const data =
      updateEntrySchema.parse(
        req.body
      );


    /*
     * Update entry.
     */

    const entry =
      await updateEntry(
        entryId,
        req.user.id,
        data
      );


    res.status(200).json({
      success: true,
      message: "Entry updated successfully",
      data: entry
    });

  } catch (error) {

    next(error);
  }
};
export const voidEntryController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const entryId = parseId(req.params.id, "entry ID");
    const { reason } = voidEntrySchema.parse(req.body);

    const entry = await voidEntry(entryId, req.user, reason);

    res.status(200).json({
      success: true,
      message: "Receipt voided successfully",
      data: entry
    });
  } catch (error) {
    next(error);
  }
};

export const getAllEntriesController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {

  try {

    const { limit, ...query } =
      listQuerySchema.parse(req.query);

    const result = await getAllEntries({
      userId: req.user.id,
      role: req.user.role,
      ...query,
      limit: Math.min(limit, 100)
    });

    res.status(200).json({
      success: true,
      data: result
    });

  } catch (error) {
    next(error);
  }
};





export const getEntryByReceiptNumberController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // --------------------------------------------------
    // 1. Validate authentication
    // --------------------------------------------------

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Unauthorized"
      });

      return;
    }

    // --------------------------------------------------
    // 2. Get receipt number
    // --------------------------------------------------

    const receiptNo = String(
      req.params.receiptNo
    ).trim();

    if (!receiptNo) {
      res.status(400).json({
        success: false,
        message: "Receipt number is required"
      });

      return;
    }


    // --------------------------------------------------
    // 4. Fetch receipt
    // --------------------------------------------------

    const entry =
      await getEntryByReceiptNumber(
        receiptNo,
        req.user
      );

    if (!entry) {
      res.status(404).json({
        success: false,
        message: "Receipt not found"
      });

      return;
    }

    // --------------------------------------------------
    // 5. Response
    // --------------------------------------------------

    res.status(200).json({
      success: true,
      message: "Receipt fetched successfully",
      data: entry
    });

  } catch (error) {
    next(error);
  }
};


export const getEntryByChallanIdController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // --------------------------------------------------
    // 1. Validate authentication
    // --------------------------------------------------

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Unauthorized"
      });

      return;
    }

    // --------------------------------------------------
    // 2. Get challan ID
    // --------------------------------------------------

    const challanId = parseId(req.params.challanId, "challan ID");


    // --------------------------------------------------
    // 4. Fetch entry by challan
    // --------------------------------------------------

    const entry =
      await getEntryByChallanId(
        challanId,
        req.user
      );

    if (!entry) {
      res.status(404).json({
        success: false,
        message: "Receipt not found for this challan"
      });

      return;
    }

    // --------------------------------------------------
    // 5. Response
    // --------------------------------------------------

    res.status(200).json({
      success: true,
      message: "Receipt fetched successfully",
      data: entry
    });

  } catch (error) {
    next(error);
  }
}
