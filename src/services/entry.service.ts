import {
  Prisma
} from "@prisma/client";


import { UserRole } from "@prisma/client";
import {
  prisma
} from "../config/database";


/*
 * ============================================================
 * Types
 * ============================================================
 */

interface CreateEntryItemInput {
  productId: number;
  weightKg: number;
}
interface GetEntriesInput {
  userId: number;
  role: UserRole;
  page?: number;
  limit?: number;
}

interface CreateEntryInput {
challanId?: number;
  items: CreateEntryItemInput[];

  consignorName: string;
  consigneeName: string;

  consignorGstNo?: string | null;
  consigneeGstNo?: string | null;

  fromLocation: string;
  toLocation: string;

  eWayBillNo?: string | null;
  truckNo: string;
}


interface UpdateEntryInput {

  /*
   * If items is provided, existing items are replaced.
   */

  items?: CreateEntryItemInput[];
   challanId?: number;
  consignorName?: string;
  consigneeName?: string;

  consignorGstNo?: string | null;
  consigneeGstNo?: string | null;

  fromLocation?: string;
  toLocation?: string;

  eWayBillNo?: string | null;
  truckNo?: string;
}


/*
 * ============================================================
 * Create Entry
 * ============================================================
 */

export const createEntry = async (
  retailerId: number,
  data: CreateEntryInput
) => {
  return prisma.$transaction(async (tx) => {

    // --------------------------------------------------
    // 1. Verify retailer
    // --------------------------------------------------

    const retailer = await tx.user.findUnique({
      where: {
        id: retailerId
      }
    });

    if (!retailer) {
      throw new Error("Retailer not found");
    }

    if (!retailer.isActive) {
      throw new Error(
        "Retailer account is inactive"
      );
    }

    if (retailer.role !== "RETAILER") {
      throw new Error(
        "Only retailers can create entries"
      );
    }

    // --------------------------------------------------
    // 2. Validate items
    // --------------------------------------------------

    if (!data.items || data.items.length === 0) {
      throw new Error(
        "At least one product is required"
      );
    }

    // Prevent same product from being added twice
    const productIds = data.items.map(
      (item) => item.productId
    );

    const uniqueProductIds =
      new Set(productIds);

    if (
      uniqueProductIds.size !==
      productIds.length
    ) {
      throw new Error(
        "Duplicate products are not allowed in the same receipt"
      );
    }

    // --------------------------------------------------
    // 3. Get products
    // --------------------------------------------------

    const products =
      await tx.product.findMany({
        where: {
          id: {
            in: productIds
          },
          isActive: true
        }
      });

    if (
      products.length !==
      productIds.length
    ) {
      throw new Error(
        "One or more products are invalid or inactive"
      );
    }

    // --------------------------------------------------
    // 4. Calculate each item
    // --------------------------------------------------

    const calculatedItems: {
      productId: number;
      weightKg: Prisma.Decimal;
      ratePerKg: Prisma.Decimal;
      totalAmount: Prisma.Decimal;
    }[] = [];

    let totalWeight =
      new Prisma.Decimal(0);

    let totalAmount =
      new Prisma.Decimal(0);

    for (const item of data.items) {

      if (
        !Number.isFinite(item.weightKg) ||
        item.weightKg <= 0
      ) {
        throw new Error(
          `Invalid weight for product ${item.productId}`
        );
      }

      // Find product
      const product =
        products.find(
          (p) =>
            p.id === item.productId
        );

      if (!product) {
        throw new Error(
          `Product ${item.productId} not found`
        );
      }

      // Get current active rate
      const rate =
        await tx.rate.findFirst({
          where: {
            productId:
              item.productId,

            isActive: true,

            effectiveFrom: {
              lte: new Date()
            }
          },

          orderBy: {
            effectiveFrom: "desc"
          }
        });

      if (!rate) {
        throw new Error(
          `No active rate configured for ${product.name}`
        );
      }

      const weight =
        new Prisma.Decimal(
          item.weightKg
        );

      const itemAmount =
        weight.mul(rate.ratePerKg);

      calculatedItems.push({
        productId:
          product.id,

        weightKg:
          weight,

        ratePerKg:
          rate.ratePerKg,

        totalAmount:
          itemAmount
      });

      totalWeight =
        totalWeight.add(weight);

      totalAmount =
        totalAmount.add(
          itemAmount
        );
    }

    // --------------------------------------------------
    // 5. Generate receipt number
    // --------------------------------------------------

    const receiptNumber =
      `REC-${Date.now()}`;

    // --------------------------------------------------
    // 6. Create Entry + Items
    // --------------------------------------------------

    // --------------------------------------------------
// Create Challan automatically
// Driver name will be updated later
// --------------------------------------------------

const challan = await tx.challan.create({
  data: {
    truckNo: data.truckNo ?? null,
    fromLocation: data.fromLocation ?? null,
    toLocation: data.toLocation ?? null,
    driverName: ""
  }
});

// --------------------------------------------------
// Create Entry
// Automatically link generated Challan ID
// --------------------------------------------------

const entry = await tx.entry.create({
  data: {
    challanId: challan.id,

    receiptNumber,

    retailerId,

    consignorName:
      data.consignorName ?? null,

    consigneeName:
      data.consigneeName ?? null,

    consignorGstNo:
      data.consignorGstNo ?? null,

    consigneeGstNo:
      data.consigneeGstNo ?? null,

    fromLocation:
      data.fromLocation ?? null,

    toLocation:
      data.toLocation ?? null,

    eWayBillNo:
      data.eWayBillNo ?? null,

    truckNo:
      data.truckNo ?? null,

    totalWeight,

    totalAmount,

    items: {
      create: calculatedItems
    }
  },

  include: {
    challan: true,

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
    },

    retailer: {
      select: {
        id: true,
        name: true,
        username: true
      }
    }
  }
});

    return entry;
  });
}


/*
 * ============================================================
 * Update Entry
 * ============================================================
 */

export const updateEntry = async (
  entryId: number,
  retailerId: number,
  data: UpdateEntryInput
) => {

  return prisma.$transaction(
    async (tx) => {

      /*
       * ------------------------------------------------------
       * 1. Find existing Entry
       * ------------------------------------------------------
       */

      const existingEntry =
        await tx.entry.findUnique({

          where: {
            id: entryId
          },

          include: {
            items: true
          }
        });


      if (!existingEntry) {

        throw new Error(
          "Entry not found"
        );
      }


      /*
       * ------------------------------------------------------
       * 2. Ownership validation
       * ------------------------------------------------------
       */

      if (
        existingEntry.retailerId !==
        retailerId
      ) {

        throw new Error(
          "You are not allowed to update this entry"
        );
      }


      /*
       * ------------------------------------------------------
       * 3. Prepare Entry-level update
       * ------------------------------------------------------
       */

      const entryUpdateData: Prisma.EntryUpdateInput = {};


      if (
        data.consignorName !==
        undefined
      ) {

        entryUpdateData.consignorName =
          data.consignorName;
      }


      if (
        data.consigneeName !==
        undefined
      ) {

        entryUpdateData.consigneeName =
          data.consigneeName;
      }


      if (
        data.consignorGstNo !==
        undefined
      ) {

        entryUpdateData.consignorGstNo =
          data.consignorGstNo;
      }


      if (
        data.consigneeGstNo !==
        undefined
      ) {

        entryUpdateData.consigneeGstNo =
          data.consigneeGstNo;
      }


      if (
        data.fromLocation !==
        undefined
      ) {

        entryUpdateData.fromLocation =
          data.fromLocation;
      }


      if (
        data.toLocation !==
        undefined
      ) {

        entryUpdateData.toLocation =
          data.toLocation;
      }


      if (
        data.eWayBillNo !==
        undefined
      ) {

        entryUpdateData.eWayBillNo =
          data.eWayBillNo;
      }

if (data.challanId !== undefined) {
  if (data.challanId === null) {
    entryUpdateData.challan = {
      disconnect: true
    };
  } else {
    const challan = await tx.challan.findUnique({
      where: {
        id: data.challanId
      }
    });

    if (!challan) {
      throw new Error("Challan not found");
    }

    entryUpdateData.challan = {
      connect: {
        id: data.challanId
      }
    };
  }
}
      if (
        data.truckNo !==
        undefined
      ) {

        entryUpdateData.truckNo =
          data.truckNo;
      }


      /*
       * ------------------------------------------------------
       * 4. Update products/items if supplied
       * ------------------------------------------------------
       *
       * We treat the provided items array as the new complete
       * item list for this receipt.
       */

      if (
        data.items !== undefined
      ) {

        /*
         * ----------------------------------------------
         * Duplicate product validation
         * ----------------------------------------------
         */

        const productIds =
          data.items.map(
            item =>
              item.productId
          );


        const uniqueProductIds =
          new Set(productIds);


        if (
          uniqueProductIds.size !==
          productIds.length
        ) {

          throw new Error(
            "Duplicate products are not allowed in the same entry"
          );
        }


        /*
         * ----------------------------------------------
         * Fetch products
         * ----------------------------------------------
         */

        const products =
          await tx.product.findMany({

            where: {

              id: {
                in: productIds
              },

              isActive: true
            },

            select: {
              id: true,
              name: true,
              code: true
            }
          });


        if (
          products.length !==
          productIds.length
        ) {

          throw new Error(
            "One or more products are invalid or inactive"
          );
        }


        /*
         * ----------------------------------------------
         * Fetch current rates
         * ----------------------------------------------
         */

        const now =
          new Date();


        const rates =
          await tx.rate.findMany({

            where: {

              productId: {
                in: productIds
              },

              isActive: true,

              effectiveFrom: {
                lte: now
              },

              OR: [
                {
                  effectiveTo: null
                },
                {
                  effectiveTo: {
                    gt: now
                  }
                }
              ]
            },

            orderBy: {
              effectiveFrom: "desc"
            }
          });


        /*
         * ----------------------------------------------
         * Build rate map
         * ----------------------------------------------
         */

        const rateMap =
          new Map<
            number,
            typeof rates[number]
          >();


        for (
          const rate of rates
        ) {

          if (
            !rateMap.has(
              rate.productId
            )
          ) {

            rateMap.set(
              rate.productId,
              rate
            );
          }
        }


        /*
         * ----------------------------------------------
         * Calculate new items
         * ----------------------------------------------
         */

        const calculatedItems =
          data.items.map(
            item => {

              const rate =
                rateMap.get(
                  item.productId
                );


              if (!rate) {

                throw new Error(
                  `No active rate configured for product ID ${item.productId}`
                );
              }


              const weight =
                new Prisma.Decimal(
                  item.weightKg
                );


              const totalAmount =
                weight.mul(
                  rate.ratePerKg
                );


              return {

                productId:
                  item.productId,

                weightKg:
                  weight,

                ratePerKg:
                  rate.ratePerKg,

                totalAmount
              };
            }
          );


        /*
         * ----------------------------------------------
         * Calculate new grand total
         * ----------------------------------------------
         */

        let grandTotal =
          new Prisma.Decimal(0);


        for (
          const item of calculatedItems
        ) {

          grandTotal =
            grandTotal.add(
              item.totalAmount
            );
        }


        /*
         * ----------------------------------------------
         * Delete old items
         * ----------------------------------------------
         */

        await tx.entryItem.deleteMany({
          where: {
            entryId
          }
        });


        /*
         * ----------------------------------------------
         * Create new items
         * ----------------------------------------------
         */

        await tx.entryItem.createMany({

          data:
            calculatedItems.map(
              item => ({
                entryId,

                productId:
                  item.productId,

                weightKg:
                  item.weightKg,

                ratePerKg:
                  item.ratePerKg,

                totalAmount:
                  item.totalAmount
              })
            )
        });


        /*
         * ----------------------------------------------
         * Update grand total
         * ----------------------------------------------
         */

        entryUpdateData.totalAmount =
          grandTotal;
      }


      /*
       * ------------------------------------------------------
       * 5. Update Entry
       * ------------------------------------------------------
       */

      await tx.entry.update({

        where: {
          id: entryId
        },

        data:
          entryUpdateData
      });


      /*
       * ------------------------------------------------------
       * 6. Fetch final Entry
       * ------------------------------------------------------
       */

      const updatedEntry =
        await tx.entry.findUnique({

          where: {
            id: entryId
          },

          include: {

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
            },

            retailer: {
              select: {
                id: true,
                name: true,
                username: true
              }
            }
          }
        });


      if (!updatedEntry) {

        throw new Error(
          "Entry could not be retrieved after update"
        );
      }


      return formatEntryResponse(
        updatedEntry
      );
    }
  );
};


/*
 * ============================================================
 * Receipt Number Generator
 * ============================================================
 *
 * Example:
 *
 * REC-20260820-143512-A8F31C
 *
 * Using random UUID characters prevents two simultaneous
 * requests from generating the same receipt number.
 * ============================================================
 */

const generateReceiptNumber = (): string => {

  const now =
    new Date();


  const year =
    now.getFullYear();


  const month =
    String(
      now.getMonth() + 1
    ).padStart(2, "0");


  const day =
    String(
      now.getDate()
    ).padStart(2, "0");


  const hours =
    String(
      now.getHours()
    ).padStart(2, "0");


  const minutes =
    String(
      now.getMinutes()
    ).padStart(2, "0");


  const seconds =
    String(
      now.getSeconds()
    ).padStart(2, "0");


  /*
   * Random 6-character suffix.
   */

  const random =
    Math.random()
      .toString(36)
      .substring(2, 8)
      .toUpperCase();


  return `REC-${year}${month}${day}-${hours}${minutes}${seconds}-${random}`;
};


/*
 * ============================================================
 * Format Entry Response
 * ============================================================
 *
 * Keeps Decimal values as strings so that the API does not
 * lose financial precision.
 * ============================================================
 */

const formatEntryResponse = (
  entry: any
) => {

  return {

    id: entry.id,

    receiptNumber:
      entry.receiptNumber,

    retailerId:
      entry.retailerId,

    consignorName:
      entry.consignorName,

    consigneeName:
      entry.consigneeName,

    consignorGstNo:
      entry.consignorGstNo,

    consigneeGstNo:
      entry.consigneeGstNo,

    fromLocation:
      entry.fromLocation,

    toLocation:
      entry.toLocation,

    eWayBillNo:
      entry.eWayBillNo,

    truckNo:
      entry.truckNo,

    items:
      entry.items.map(
        (item: any) => ({

          id:
            item.id,

          product: {
            id:
              item.product.id,

            name:
              item.product.name,

            code:
              item.product.code
          },

          weightKg:
            item.weightKg.toString(),

          ratePerKg:
            item.ratePerKg.toString(),

          totalAmount:
            item.totalAmount.toString()
        })
      ),

    totalAmount:
      entry.totalAmount.toString(),

    createdAt:
      entry.createdAt,

    updatedAt:
      entry.updatedAt,

    retailer:
      entry.retailer
  };
};

export const getAllEntries = async ({
  userId,
  role,
  page = 1,
  limit = 20
}: GetEntriesInput) => {

  const skip = (page - 1) * limit;

  const where =
    role === "ADMIN"
      ? {}
      : {
          retailerId: userId
        };

  const [entries, total] = await prisma.$transaction([

    prisma.entry.findMany({
      where,

      orderBy: {
        createdAt: "desc"
      },

      skip,
      take: limit,

      select: {
  id: true,
  receiptNumber: true,
  consignorName: true,
  consigneeName: true,
  fromLocation: true,
  toLocation: true,
  truckNo: true,
  eWayBillNo: true,
  status: true,
  orderStatus:true,
  totalWeight: true,
  totalAmount: true,
  createdAt: true,
  challanId: true,

  challan: {
    select: {
      id: true,
      truckNo: true,
      driverName: true,
      fromLocation: true,
      toLocation: true,
      createdAt: true,

      items: {
        select: {
          id: true,
          weightKg: true,

          product: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      },
    },
  },
}
    }),

    prisma.entry.count({
      where
    })

  ]);

  return {
    receipts: entries.map((entry) => ({
      id: entry.id,

      receiptNumber: entry.receiptNumber,

      challanNo: entry.challanId,

      consignorName: entry.consignorName,

      consigneeName: entry.consigneeName,

      fromLocation: entry.fromLocation,

      toLocation: entry.toLocation,

      truckNo: entry.truckNo,

      eWayBillNo: entry.eWayBillNo,
      status: entry.status,

      orderStatus: entry.orderStatus,

      totalWeight: Number(entry.totalWeight),

      totalAmount: Number(entry.totalAmount),

      createdAt: entry.createdAt
    })),

    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  };
};

export const getEntryByReceiptNumber = async (
  receiptNumber: string,
  retailerId: number
) => {

  const entry =
    await prisma.entry.findFirst({
      where: {
        receiptNumber,
        retailerId
      },

      include: {
        retailer: {
          select: {
            id: true,
            name: true,
            username: true
          }
        },

        challan: {
          include: {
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
        },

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

  return entry;
};


export const getEntryByChallanId = async (
  challanId: number,
  retailerId: number
) => {

  const entry =
    await prisma.entry.findFirst({
      where: {
        challanId,
        retailerId
      },

      include: {
        retailer: {
          select: {
            id: true,
            name: true,
            username: true
          }
        },

        challan: {
          include: {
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
        },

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

  return entry;
};