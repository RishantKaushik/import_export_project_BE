import { Router } from "express";

import {
  createEntryController,
  updateEntryController,
  getAllEntriesController,
  voidEntryController,
  getEntryByChallanIdController,
  getEntryByReceiptNumberController
} from "../controllers/entry.controller";
import {
  authenticate
} from "../middleware/auth.middleware";

import {
  authorizeRoles
} from "../middleware/role.middleware";

const router = Router();

router.use(authenticate);

// Admins can look at every receipt and void one. Only retailers issue and
// edit receipts.
router.post(
  "/",
  authorizeRoles("RETAILER"),
  createEntryController
);

router.put(
  "/:id",
  authorizeRoles("RETAILER"),
  updateEntryController
);

router.post(
  "/:id/void",
  authorizeRoles("ADMIN", "RETAILER"),
  voidEntryController
);

router.get(
  "/",
  authorizeRoles("ADMIN", "RETAILER"),
  getAllEntriesController
);

router.get(
  "/receipt/:receiptNo",
  authorizeRoles("ADMIN", "RETAILER"),
  getEntryByReceiptNumberController
);

router.get(
  "/challan/:challanId",
  authorizeRoles("ADMIN", "RETAILER"),
  getEntryByChallanIdController
);

export default router;
