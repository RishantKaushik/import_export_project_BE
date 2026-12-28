import { Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { AppError } from "../utils/app-error";

export interface CreateChallanInput {
  entryId: number;

  truckNo: string;
  driverName: string;
  fromLocation: string;
  toLocation: string;

  creationDate?: Date;
}


interface UpdateChallanItemInput {
  productId: number;
  weightKg: number;
}

interface UpdateChallanInput {
  truckNo?: string;
  driverName?: string;
  fromLocation?: string;
  toLocation?: string;
  items?: UpdateChallanItemInput[];
}


export const createChallan = async (
  retailerId: number,
  data: CreateChallanInput
) => {
  return prisma.$transaction(async (tx) => {

    // --------------------------------------------------
    // 1. Get entry
    // --------------------------------------------------

    const entry = await tx.entry.findUnique({
      where: {
        id: data.entryId
      },

      include: {
        items: true
      }
    });

    if (!entry) {
      throw new AppError(404, "Entry not found");
    }

    // --------------------------------------------------
    // 2. Verify ownership
    // --------------------------------------------------

    if (entry.retailerId !== retailerId) {
      throw new AppError(
        403,
        "You are not allowed to create a challan for this entry"
      );
    }

    if (entry.status === "VOID") {
      throw new AppError(
        409,
        "A void receipt cannot get a challan"
      );
    }

    // --------------------------------------------------
    // 3. Prevent duplicate challan
    // --------------------------------------------------

    if (entry.challanId) {
      throw new AppError(
        409,
        `Challan ${entry.challanId} is already assigned to this receipt`
      );
    }

    // --------------------------------------------------
    // 4. Entry must contain products
    // --------------------------------------------------

    if (!entry.items.length) {
      throw new AppError(
        400,
        "Cannot create challan because entry has no products"
      );
    }

    // --------------------------------------------------
    // 5. Create challan
    // --------------------------------------------------

    const challan = await tx.challan.create({
      data: {
        truckNo: data.truckNo,
        driverName: data.driverName,
        fromLocation: data.fromLocation,
        toLocation: data.toLocation,

        ...(data.creationDate && {
          creationDate: data.creationDate
        }),

        entry: {
          connect: {
            id: entry.id
          }
        },

        items: {
          create: entry.items.map((item) => ({
            productId: item.productId,


            weightKg: item.weightKg
          }))
        }
      },

      include: {
        items: true
      }
    });

    // --------------------------------------------------
    // 6. Return complete challan
    // --------------------------------------------------

    return tx.challan.findUnique({
      where: {
        id: challan.id
      },

      include: {
        entry: {
          select: {
            id: true,
            receiptNumber: true
          }
        },

        items: {
          select: {
            id: true,
            productId: true,
            product: {
              select: { id: true, name: true, code: true }
            },
            weightKg: true
          }
        }
      }
    });
  });
};
export const updateChallan = async (
  challanId: number,
  retailerId: number,
  data: UpdateChallanInput
) => {
  return prisma.$transaction(async (tx) => {
    // --------------------------------------------------
    // 1. Find challan
    // --------------------------------------------------

    const existingChallan = await tx.challan.findUnique({
      where: {
        id: challanId
      },
      include: {
        entry: true,
        items: true
      }
    });

    if (!existingChallan) {
      throw new AppError(404, "Challan not found");
    }

    // --------------------------------------------------
    // 2. Verify ownership through Entry
    // --------------------------------------------------

    if (
      existingChallan.entry?.retailerId !== retailerId
    ) {
      throw new AppError(
        403,
        "You are not allowed to update this challan"
      );
    }

    if (existingChallan.entry.status === "VOID") {
      throw new AppError(
        409,
        "The challan of a void receipt cannot be changed"
      );
    }

    // --------------------------------------------------
    // 3. Prepare basic challan update
    // --------------------------------------------------

    const challanUpdateData: Prisma.ChallanUpdateInput = {};

    if (data.truckNo !== undefined) {
      challanUpdateData.truckNo = data.truckNo;
    }

    if (data.driverName !== undefined) {
      challanUpdateData.driverName = data.driverName;
    }

    if (data.fromLocation !== undefined) {
      challanUpdateData.fromLocation = data.fromLocation;
    }

    if (data.toLocation !== undefined) {
      challanUpdateData.toLocation = data.toLocation;
    }

    // --------------------------------------------------
    // 4. Update challan basic details
    // --------------------------------------------------

    if (Object.keys(challanUpdateData).length > 0) {
      await tx.challan.update({
        where: {
          id: challanId
        },
        data: challanUpdateData
      });
    }

    // --------------------------------------------------
    // 5. Replace challan items if supplied
    // --------------------------------------------------

    if (data.items !== undefined) {
      if (data.items.length === 0) {
        throw new AppError(
          400,
          "At least one challan item is required"
        );
      }

      // ----------------------------------------------
      // Validate product IDs
      // ----------------------------------------------

      const productIds = data.items.map(
        (item) => item.productId
      );

      const products = await tx.product.findMany({
        where: {
          id: {
            in: productIds
          },
          isActive: true
        }
      });

      const productIdSet = new Set(
        products.map(
          (product) => product.id
        )
      );

      for (const item of data.items) {
        if (!productIdSet.has(item.productId)) {
          throw new AppError(
            400,
            `Product ${item.productId} not found or inactive`
          );
        }
      }

      // ----------------------------------------------
      // Delete old challan items
      // ----------------------------------------------

      await tx.challanItem.deleteMany({
        where: {
          challanId
        }
      });

      // ----------------------------------------------
      // Create new challan items
      // ----------------------------------------------

      await tx.challanItem.createMany({
        data: data.items.map((item) => ({
          challanId,
          productId: item.productId,
          weightKg: item.weightKg
        }))
      });
    }

    // --------------------------------------------------
    // 6. Return updated challan
    // --------------------------------------------------

    const updatedChallan =
      await tx.challan.findUnique({
        where: {
          id: challanId
        },
        include: {
          entry: true,

          items: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  code: true
                }
              }
            }
          }
        }
      });

    return updatedChallan;
  });
};