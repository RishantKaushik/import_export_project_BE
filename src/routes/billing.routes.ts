import { Router } from "express";

import * as billing from "../controllers/billing.controller";
import { authorizeRoles } from "../middleware/role.middleware";

// Each retailer bills their own customers. The admin can only look.
const manage = authorizeRoles("RETAILER");

export const customerRoutes = Router();
customerRoutes.get("/", billing.getCustomers);
customerRoutes.post("/", manage, billing.postCustomer);
customerRoutes.put("/:id", manage, billing.putCustomer);
customerRoutes.patch("/:id/status", manage, billing.patchCustomerStatus);

export const invoiceRoutes = Router();
invoiceRoutes.get("/", billing.getInvoices);
invoiceRoutes.get("/:id", billing.getInvoiceById);
invoiceRoutes.post("/", manage, billing.postInvoice);
invoiceRoutes.post("/:id/cancel", manage, billing.postInvoiceCancel);
invoiceRoutes.post("/:id/payments", manage, billing.postPayment);
invoiceRoutes.post(
  "/:id/payments/:paymentId/reverse",
  manage,
  billing.postPaymentReverse
);
