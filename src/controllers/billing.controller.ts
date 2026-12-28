import type { Request, Response } from "express";
import { z } from "zod";

import {
  createCustomer,
  listCustomers,
  setCustomerStatus,
  updateCustomer
} from "../services/customer.service";
import * as invoices from "../services/invoice.service";
import { listQuery, queryFlag } from "../utils/list";
import {
  dateSchema,
  gstNoSchema,
  idSchema,
  mobileSchema,
  moneySchema,
  optionalText,
  parseId
} from "../utils/validation";

/* Customers, invoices and payments. */

const customerBody = z.object({
  name: z.string().trim().min(2).max(150),
  gstNo: optionalText(gstNoSchema),
  mobile: optionalText(mobileSchema),
  email: optionalText(
    z.string().trim().email("Enter a valid email address").max(255)
  ),
  address: optionalText(z.string().trim().max(500))
});

export const getCustomers = async (req: Request, res: Response) => {
  const query = listQuery.extend({ active: queryFlag }).parse(req.query);

  res.json({ success: true, data: await listCustomers(req.user, query) });
};

export const postCustomer = async (req: Request, res: Response) => {
  const data = customerBody.parse(req.body);

  res.status(201).json({
    success: true,
    data: await createCustomer(req.user.id, data)
  });
};

export const putCustomer = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "customer ID");
  const data = customerBody.parse(req.body);

  res.json({
    success: true,
    data: await updateCustomer(id, req.user.id, data)
  });
};

export const patchCustomerStatus = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "customer ID");
  const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);

  res.json({
    success: true,
    data: await setCustomerStatus(id, req.user.id, isActive)
  });
};

const invoiceListQuery = listQuery.extend({
  status: z.enum(["ISSUED", "CANCELLED"]).optional(),
  unpaid: queryFlag,
  customerId: z.coerce.number().pipe(idSchema).optional()
});

const invoiceBody = z.object({
  customerId: idSchema,
  entryIds: z
    .array(idSchema)
    .min(1, "Choose at least one receipt")
    .max(200),
  taxType: z.enum(["CGST_SGST", "IGST"]),
  gstRate: z
    .number()
    .min(0)
    .max(40)
    .refine(
      (rate) => Math.round(rate * 100) / 100 === rate,
      "GST rate can have at most 2 decimal places"
    ),
  dueDate: optionalText(dateSchema),
  notes: optionalText(z.string().trim().max(1000))
});

const reasonBody = z.object({
  reason: z
    .string({ error: "Enter a reason" })
    .trim()
    .min(1, "Enter a reason")
    .max(300)
});

const paymentBody = z.object({
  amount: moneySchema,
  method: z.enum(["CASH", "UPI", "BANK", "CHEQUE"]),
  reference: optionalText(z.string().trim().max(100)),
  paidOn: dateSchema
});

export const getInvoices = async (req: Request, res: Response) => {
  const query = invoiceListQuery.parse(req.query);

  res.json({
    success: true,
    data: await invoices.listInvoices(req.user, query)
  });
};

export const getInvoiceById = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "invoice ID");

  res.json({ success: true, data: await invoices.getInvoice(id, req.user) });
};

export const postInvoice = async (req: Request, res: Response) => {
  const data = invoiceBody.parse(req.body);

  res.status(201).json({
    success: true,
    data: await invoices.createInvoice(req.user.id, data)
  });
};

export const postInvoiceCancel = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "invoice ID");
  const { reason } = reasonBody.parse(req.body);

  res.json({
    success: true,
    data: await invoices.cancelInvoice(id, req.user.id, reason)
  });
};

export const postPayment = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "invoice ID");
  const data = paymentBody.parse(req.body);

  res.status(201).json({
    success: true,
    data: await invoices.recordPayment(id, req.user.id, data)
  });
};

export const postPaymentReverse = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "invoice ID");
  const paymentId = parseId(req.params.paymentId, "payment ID");
  const { reason } = reasonBody.parse(req.body);

  res.json({
    success: true,
    data: await invoices.reversePayment(id, paymentId, req.user.id, reason)
  });
};
