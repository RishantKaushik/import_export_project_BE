import { Router } from "express";

import {
  createChallanController,
  updateChallanController
} from "../controllers/challan.controller";

import { authenticate } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("RETAILER"),
  createChallanController
);

router.put(
  "/:id",
  authenticate,
  authorizeRoles("RETAILER"),
  updateChallanController
);

export default router;