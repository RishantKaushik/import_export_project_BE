import {
  Prisma,
  type InvoiceStatus,
  type PaymentMethod,
  type TaxType
} from "@prisma/client";

import { prisma } from "../config/database";
import { AppError } from "../utils/app-error";
import { financialYear, todayInIndia } from "../utils/india-date";
import {
  contains,
  pageOf,
  pagination,
  type ListQuery
} from "../utils/list";
import { visibleTo, type Viewer } from "../utils/scope";
import { nextNumber } from "./document-number.service";

type Tx = Prisma.TransactionClient;

export interface InvoiceInput {
  customerId: number;
  entryIds: number[];
  taxType: TaxType;
  gstRate: number;
  dueDate?: Date | null;
  notes?: string | null;
}

export interface PaymentInput {
  amount: number;
  method: PaymentMethod;
  reference?: string | null;
  paidOn: Date;
}

const MAX_TOTAL = new Prisma.Decimal("999999999999.99");

const invoiceDetails = {
  retailer: {
    select: {
      id: true,
      name: true,
      retailerShopName: true,
      retailerGstNo: true,
      retailerOfficeAddress: true,
      retailerMobileNo: true,
      retailerEmail: true
    }
  },
  items: { orderBy: { id: "asc" } },
  payments: { orderBy: { id: "asc" } }
} as const satisfies Prisma.InvoiceInclude;

const percentOf = (amount: Prisma.Decimal, rate: Prisma.Decimal) =>
  amount
    .mul(rate)
    .div(100)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export const calculateTax = (
  subtotal: Prisma.Decimal,
  taxType: TaxType,
  gstRate: Prisma.Decimal
) => {
  const zero = new Prisma.Decimal(0);
  // Both halves are rounded the same way, so CGST always equals SGST.
  const half =
    taxType === "CGST_SGST" ? percentOf(subtotal, gstRate.div(2)) : zero;
  const igst = taxType === "IGST" ? percentOf(subtotal, gstRate) : zero;

  return {
    cgst: half,
    sgst: half,
    igst,
    total: subtotal.add(half).add(half).add(igst)
  };
};

export const listInvoices = async (
  viewer: Viewer,
  query: ListQuery & {
    status?: InvoiceStatus;
    unpaid?: boolean;
    customerId?: number;
  }
) => {
  const search = contains(query.search);
  const where: Prisma.InvoiceWhereInput = {
    ...visibleTo(viewer),
    status: query.unpaid ? "ISSUED" : query.status,
    customerId: query.customerId,
    ...(query.unpaid
      ? { amountPaid: { lt: prisma.invoice.fields.total } }
      : {}),
    ...(search
      ? { OR: [{ invoiceNo: search }, { customerName: search }] }
      : {})
  };

  const [invoices, total, sums] = await prisma.$transaction([
    prisma.invoice.findMany({
      where,
      orderBy: { id: "desc" },
      include: { retailer: { select: { id: true, name: true } } },
      ...pageOf(query)
    }),
    prisma.invoice.count({ where }),
    prisma.invoice.aggregate({
      where: { AND: [where, { status: "ISSUED" }] },
      _sum: { total: true, amountPaid: true }
    })
  ]);

  const billed = sums._sum.total ?? new Prisma.Decimal(0);
  const received = sums._sum.amountPaid ?? new Prisma.Decimal(0);

  return {
    items: invoices,
    pagination: pagination(query, total),
    // Of all matching invoices, not only this page.
    summary: {
      billed: billed.toFixed(2),
      received: received.toFixed(2),
      outstanding: billed.sub(received).toFixed(2)
    }
  };
};

export const getInvoice = async (id: number, viewer: Viewer) => {
  const invoice = await prisma.invoice.findFirst({
    where: { id, ...visibleTo(viewer) },
    include: invoiceDetails
  });

  if (!invoice) {
    throw new AppError(404, "Invoice not found");
  }

  return invoice;
};

export const createInvoice = (retailerId: number, data: InvoiceInput) =>
  prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({
      where: { id: data.customerId, retailerId, isActive: true }
    });

    if (!customer) {
      throw new AppError(400, "Choose an active customer");
    }

    const ids = [...new Set(data.entryIds)];

    // Locked, so that a receipt cannot be edited, voided or billed a second
    // time while its invoice is being made.
    await tx.$queryRaw`SELECT "id" FROM "Entry" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;

    const entries = await tx.entry.findMany({
      where: { id: { in: ids }, retailerId },
      orderBy: { id: "asc" }
    });

    if (entries.length !== ids.length) {
      throw new AppError(400, "A receipt does not exist");
    }

    for (const entry of entries) {
      if (entry.status === "VOID") {
        throw new AppError(409, `Receipt ${entry.receiptNumber} is void`);
      }

      if (entry.invoiceId) {
        throw new AppError(
          409,
          `Receipt ${entry.receiptNumber} is already on an invoice`
        );
      }

      if (!entry.paymentType) {
        throw new AppError(
          400,
          `Set who pays on receipt ${entry.receiptNumber} first`
        );
      }
    }

    const subtotal = entries.reduce(
      (sum, entry) => sum.add(entry.totalAmount),
      new Prisma.Decimal(0)
    );
    const tax = calculateTax(
      subtotal,
      data.taxType,
      new Prisma.Decimal(data.gstRate)
    );

    if (tax.total.gt(MAX_TOTAL)) {
      throw new AppError(400, "The invoice total is too large");
    }

    const issueDate = todayInIndia();

    if (data.dueDate && data.dueDate < issueDate) {
      throw new AppError(400, "The due date cannot be in the past");
    }

    const invoice = await tx.invoice.create({
      data: {
        retailerId,
        customerId: customer.id,
        customerName: customer.name,
        customerGstNo: customer.gstNo,
        customerAddress: customer.address,
        // At most 16 characters and a new series each financial year, for
        // example INV/26-27/00001.
        invoiceNo: await nextNumber(
          tx,
          retailerId,
          `INV/${financialYear(issueDate)}`
        ),
        issueDate,
        dueDate: data.dueDate ?? null,
        notes: data.notes ?? null,
        taxType: data.taxType,
        gstRate: data.gstRate,
        subtotal,
        ...tax,
        items: {
          create: entries.map((entry) => ({
            entryId: entry.id,
            receiptNumber: entry.receiptNumber,
            description: `Freight ${entry.fromLocation ?? "-"} to ${entry.toLocation ?? "-"}`,
            weightKg: entry.totalWeight,
            amount: entry.totalAmount
          }))
        }
      }
    });

    await tx.entry.updateMany({
      where: { id: { in: ids } },
      data: { invoiceId: invoice.id }
    });

    return tx.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      include: invoiceDetails
    });
  });

/** Changes to one invoice and its payments run one after the other. */
const lockInvoice = async (tx: Tx, id: number, retailerId: number) => {
  await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;

  const invoice = await tx.invoice.findFirst({ where: { id, retailerId } });

  if (!invoice) {
    throw new AppError(404, "Invoice not found");
  }

  if (invoice.status === "CANCELLED") {
    throw new AppError(409, "This invoice is cancelled");
  }

  return invoice;
};

export const cancelInvoice = (
  id: number,
  retailerId: number,
  reason: string
) =>
  prisma.$transaction(async (tx) => {
    const invoice = await lockInvoice(tx, id, retailerId);

    if (invoice.amountPaid.gt(0)) {
      throw new AppError(
        409,
        "Reverse the payments before cancelling the invoice"
      );
    }

    // The receipts can be corrected and billed again.
    await tx.entry.updateMany({
      where: { invoiceId: id },
      data: { invoiceId: null }
    });

    return tx.invoice.update({
      where: { id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: reason
      },
      include: invoiceDetails
    });
  });

export const recordPayment = (
  id: number,
  retailerId: number,
  data: PaymentInput
) =>
  prisma.$transaction(async (tx) => {
    const invoice = await lockInvoice(tx, id, retailerId);
    const balance = invoice.total.sub(invoice.amountPaid);

    if (balance.lt(data.amount)) {
      throw new AppError(
        400,
        `The payment is more than the balance of ${balance.toFixed(2)}`
      );
    }

    if (data.paidOn > todayInIndia()) {
      throw new AppError(400, "The payment date cannot be in the future");
    }

    await tx.payment.create({ data: { ...data, invoiceId: id } });

    return tx.invoice.update({
      where: { id },
      data: { amountPaid: { increment: data.amount } },
      include: invoiceDetails
    });
  });

export const reversePayment = (
  id: number,
  paymentId: number,
  retailerId: number,
  reason: string
) =>
  prisma.$transaction(async (tx) => {
    await lockInvoice(tx, id, retailerId);

    const payment = await tx.payment.findFirst({
      where: { id: paymentId, invoiceId: id }
    });

    if (!payment) {
      throw new AppError(404, "Payment not found");
    }

    if (payment.reversedAt) {
      throw new AppError(409, "This payment is already reversed");
    }

    await tx.payment.update({
      where: { id: paymentId },
      data: { reversedAt: new Date(), reverseReason: reason }
    });

    return tx.invoice.update({
      where: { id },
      data: { amountPaid: { decrement: payment.amount } },
      include: invoiceDetails
    });
  });
