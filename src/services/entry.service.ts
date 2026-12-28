import { randomBytes } from "node:crypto";

import { Prisma, type PaymentType, type UserRole } from "@prisma/client";

import { prisma } from "../config/database";
import { AppError } from "../utils/app-error";
import { visibleTo, type Viewer } from "../utils/scope";

type Tx = Prisma.TransactionClient;

export interface EntryItemInput {
  productId: number;
  weightKg: number;
}

interface CreateEntryInput {
  items: EntryItemInput[];

  consignorName: string;
  consigneeName: string;

  consignorGstNo?: string | null;
  consigneeGstNo?: string | null;

  fromLocation: string;
  toLocation: string;

  eWayBillNo?: string | null;
  truckNo: string;

  paymentType?: PaymentType;
}

/** If items is provided, it is the new complete item list. */
type UpdateEntryInput = Partial<CreateEntryInput>;

interface GetEntriesInput {
  userId: number;
  role: UserRole;
  page?: number;
  limit?: number;
  search?: string;
  status?: EntryStatus;
  /** Active receipts that are not on a trip. */
  unassigned?: boolean;
  /** Active receipts that are not on an invoice. */
  uninvoiced?: boolean;
  /** Name of whoever pays the freight. */
  payer?: string;
}

export const ENTRY_STATUSES = ["ACTIVE", "VOID"] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

/** Largest total a Decimal(14, 2) column can hold. */
const MAX_TOTAL_AMOUNT = new Prisma.Decimal("999999999999.99");
/** Largest total a Decimal(12, 3) column can hold. */
const MAX_TOTAL_WEIGHT = new Prisma.Decimal("999999999.999");

const productSummary = {
  select: { id: true, name: true, code: true }
} as const;

const entryDetails = {
  trip: { select: { id: true, tripNo: true, status: true } },
  invoice: { select: { id: true, invoiceNo: true } },
  retailer: {
    select: { id: true, name: true, username: true }
  },
  challan: {
    include: {
      items: { include: { product: productSummary } }
    }
  },
  items: {
    include: { product: productSummary },
    orderBy: { id: "asc" }
  }
} as const satisfies Prisma.EntryInclude;

/**
 * Example: REC-20260820-143512-A8F31C09
 *
 * The random part keeps two receipts saved at the same moment apart.
 */
const generateReceiptNumber = (): string => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");

  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const random = randomBytes(4).toString("hex").toUpperCase();

  return `REC-${date}-${time}-${random}`;
};

/**
 * Prices the items and adds up the receipt totals.
 *
 * issuedRates holds the rates already printed on the receipt. A product in
 * it keeps that rate, even if its price changed or it was switched off
 * since. Only products new to the receipt get the current rate.
 */
const priceItems = async (
  tx: Tx,
  items: EntryItemInput[],
  issuedRates: Map<number, Prisma.Decimal> = new Map()
) => {
  if (items.length === 0) {
    throw new AppError(400, "At least one product is required");
  }

  const productIds = items.map((item) => item.productId);

  if (new Set(productIds).size !== productIds.length) {
    throw new AppError(
      400,
      "Duplicate products are not allowed in the same receipt"
    );
  }

  const newProductIds = productIds.filter(
    (id) => !issuedRates.has(id)
  );

  const now = new Date();

  const products = await tx.product.findMany({
    where: { id: { in: newProductIds }, isActive: true },
    include: {
      rates: {
        where: {
          isActive: true,
          effectiveFrom: { lte: now },
          OR: [
            { effectiveTo: null },
            { effectiveTo: { gt: now } }
          ]
        },
        orderBy: [{ effectiveFrom: "desc" }, { id: "desc" }],
        take: 1
      }
    }
  });

  if (products.length !== newProductIds.length) {
    throw new AppError(
      400,
      "One or more products are invalid or inactive"
    );
  }

  const rates = new Map(issuedRates);

  for (const product of products) {
    const rate = product.rates[0];

    if (!rate) {
      throw new AppError(
        400,
        `No active rate configured for ${product.name}`
      );
    }

    rates.set(product.id, rate.ratePerKg);
  }

  let totalWeight = new Prisma.Decimal(0);
  let totalAmount = new Prisma.Decimal(0);

  const pricedItems = items.map((item) => {
    const weightKg = new Prisma.Decimal(item.weightKg);
    const ratePerKg = rates.get(item.productId)!;

    // Round each line, so the total always equals the sum of the
    // amounts printed on the receipt.
    const amount = weightKg
      .mul(ratePerKg)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    totalWeight = totalWeight.add(weightKg);
    totalAmount = totalAmount.add(amount);

    return {
      productId: item.productId,
      weightKg,
      ratePerKg,
      totalAmount: amount
    };
  });

  if (
    totalAmount.gt(MAX_TOTAL_AMOUNT) ||
    totalWeight.gt(MAX_TOTAL_WEIGHT)
  ) {
    throw new AppError(400, "The receipt total is too large");
  }

  return { pricedItems, totalWeight, totalAmount };
};

export const createEntry = async (
  retailerId: number,
  data: CreateEntryInput
) => {
  return prisma.$transaction(async (tx) => {
    const { pricedItems, totalWeight, totalAmount } =
      await priceItems(tx, data.items);

    // Every receipt gets its challan. The driver is filled in later.
    const challan = await tx.challan.create({
      data: {
        truckNo: data.truckNo,
        fromLocation: data.fromLocation,
        toLocation: data.toLocation,
        driverName: "",
        items: {
          create: pricedItems.map(({ productId, weightKg }) => ({
            productId,
            weightKg
          }))
        }
      }
    });

    return tx.entry.create({
      data: {
        challanId: challan.id,
        receiptNumber: generateReceiptNumber(),
        retailerId,
        consignorName: data.consignorName,
        consigneeName: data.consigneeName,
        consignorGstNo: data.consignorGstNo ?? null,
        consigneeGstNo: data.consigneeGstNo ?? null,
        fromLocation: data.fromLocation,
        toLocation: data.toLocation,
        eWayBillNo: data.eWayBillNo ?? null,
        truckNo: data.truckNo,
        paymentType: data.paymentType,
        totalWeight,
        totalAmount,
        items: { create: pricedItems }
      },
      include: entryDetails
    });
  });
};

/** Identifies a set of goods, whatever order the lines are in. */
const goodsKey = (
  items: { productId: number; weightKg: Prisma.Decimal }[]
) =>
  items
    .map((item) => `${item.productId}:${item.weightKg.toFixed(3)}`)
    .sort()
    .join("|");

export const updateEntry = async (
  entryId: number,
  retailerId: number,
  data: UpdateEntryInput
) => {
  return prisma.$transaction(async (tx) => {
    // Two edits of the same receipt must run one after the other.
    await tx.$queryRaw`SELECT "id" FROM "Entry" WHERE "id" = ${entryId} FOR UPDATE`;

    const existing = await tx.entry.findUnique({
      where: { id: entryId },
      include: {
        items: true,
        challan: { include: { items: true } },
        trip: true
      }
    });

    if (!existing) {
      throw new AppError(404, "Entry not found");
    }

    if (existing.retailerId !== retailerId) {
      throw new AppError(
        403,
        "You are not allowed to update this entry"
      );
    }

    if (existing.status === "VOID") {
      throw new AppError(409, "A void receipt cannot be changed");
    }

    // The invoice shows what was agreed, so the receipt is frozen with it.
    if (existing.invoiceId) {
      throw new AppError(
        409,
        "This receipt is on an invoice. Cancel the invoice to change it."
      );
    }

    if (
      data.truckNo !== undefined &&
      data.truckNo !== existing.truckNo &&
      existing.trip?.dispatchedAt
    ) {
      throw new AppError(
        409,
        `The truck was set by trip ${existing.trip.tripNo} and cannot change`
      );
    }

    const { items, ...details } = data;
    const entryUpdate: Prisma.EntryUpdateInput = { ...details };
    const { challan } = existing;

    if (items) {
      const issuedRates = new Map(
        existing.items.map((item) => [item.productId, item.ratePerKg])
      );

      const { pricedItems, totalWeight, totalAmount } =
        await priceItems(tx, items, issuedRates);

      entryUpdate.items = {
        deleteMany: {},
        create: pricedItems
      };
      entryUpdate.totalWeight = totalWeight;
      entryUpdate.totalAmount = totalAmount;

      // The challan follows the receipt unless its goods were changed
      // separately.
      if (
        challan &&
        (challan.items.length === 0 ||
          goodsKey(challan.items) === goodsKey(existing.items))
      ) {
        await tx.challanItem.deleteMany({
          where: { challanId: challan.id }
        });
        await tx.challanItem.createMany({
          data: pricedItems.map(({ productId, weightKg }) => ({
            challanId: challan.id,
            productId,
            weightKg
          }))
        });
      }
    }

    // Same rule for truck and route: a value that was set separately on
    // the challan is kept.
    if (challan) {
      const challanUpdate: Prisma.ChallanUpdateInput = {};

      for (const field of [
        "truckNo",
        "fromLocation",
        "toLocation"
      ] as const) {
        if (
          details[field] !== undefined &&
          challan[field] === existing[field]
        ) {
          challanUpdate[field] = details[field];
        }
      }

      if (Object.keys(challanUpdate).length > 0) {
        await tx.challan.update({
          where: { id: challan.id },
          data: challanUpdate
        });
      }
    }

    return tx.entry.update({
      where: { id: entryId },
      data: entryUpdate,
      include: entryDetails
    });
  });
};

/**
 * Cancels a receipt. It stays in the records, marked as void, so that its
 * number and amounts can still be accounted for.
 */
export const voidEntry = (
  entryId: number,
  viewer: Viewer,
  reason: string
) =>
  prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Entry" WHERE "id" = ${entryId} FOR UPDATE`;

    const entry = await tx.entry.findFirst({
      where: { id: entryId, ...visibleTo(viewer) },
      include: { trip: true, invoice: true }
    });

    if (!entry) {
      throw new AppError(404, "Receipt not found");
    }

    if (entry.status === "VOID") {
      throw new AppError(409, "This receipt is already void");
    }

    if (entry.invoice) {
      throw new AppError(
        409,
        `Cancel invoice ${entry.invoice.invoiceNo} before voiding this receipt`
      );
    }

    if (entry.trip?.status === "DISPATCHED") {
      throw new AppError(
        409,
        `This receipt is on the road with trip ${entry.trip.tripNo}`
      );
    }

    return tx.entry.update({
      where: { id: entryId },
      data: {
        status: "VOID",
        voidReason: reason,
        voidedAt: new Date(),
        voidedById: viewer.id,
        // A trip that has not left yet goes without it.
        ...(entry.trip?.status === "PLANNED" ? { tripId: null } : {})
      },
      include: entryDetails
    });
  });

export const getAllEntries = async ({
  userId,
  role,
  page = 1,
  limit = 20,
  search,
  status,
  unassigned,
  uninvoiced,
  payer
}: GetEntriesInput) => {
  const contains = search
    ? ({ contains: search, mode: "insensitive" } as const)
    : undefined;

  const isPayer = { equals: payer, mode: "insensitive" } as const;

  const where: Prisma.EntryWhereInput = {
    ...visibleTo({ id: userId, role }),
    ...(status ? { status } : {}),
    ...(unassigned ? { tripId: null, status: "ACTIVE" } : {}),
    ...(uninvoiced ? { invoiceId: null, status: "ACTIVE" } : {}),
    ...(payer
      ? {
          AND: {
            OR: [
              { paymentType: "PAID", consignorName: isPayer },
              { paymentType: "TO_PAY", consigneeName: isPayer }
            ]
          }
        }
      : {}),
    ...(contains
      ? {
          OR: [
            { receiptNumber: contains },
            { consignorName: contains },
            { consigneeName: contains },
            { truckNo: contains }
          ]
        }
      : {})
  };

  const [entries, total] = await prisma.$transaction([
    prisma.entry.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        retailer: { select: { id: true, name: true } },
        challan: {
          select: {
            id: true,
            truckNo: true,
            driverName: true,
            fromLocation: true,
            toLocation: true,
            creationDate: true
          }
        }
      }
    }),
    prisma.entry.count({ where })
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
      createdAt: entry.createdAt,
      paymentType: entry.paymentType,
      tripId: entry.tripId,
      invoiceId: entry.invoiceId,
      retailer: entry.retailer,
      challan: entry.challan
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
  viewer: Viewer
) =>
  prisma.entry.findFirst({
    where: { receiptNumber, ...visibleTo(viewer) },
    include: entryDetails
  });

export const getEntryByChallanId = async (
  challanId: number,
  viewer: Viewer
) =>
  prisma.entry.findFirst({
    where: { challanId, ...visibleTo(viewer) },
    include: entryDetails
  });
