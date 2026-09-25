import { Router } from "express";

import {
  createEntryController,
  updateEntryController,
  getAllEntriesController,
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

router.use(
  authenticate,
  authorizeRoles("RETAILER")
);

router.post(
  "/",
  authenticate,
  createEntryController
);
router.put(
  "/:id",
  authenticate,
  updateEntryController
);
router.get(
  "/",
  authenticate,
  getAllEntriesController
);
router.get(
  "/receipt/:receiptNo",
  authenticate,
  getEntryByReceiptNumberController
);

router.get(
  "/challan/:challanId",
  authenticate,
  getEntryByChallanIdController
);

export default router;