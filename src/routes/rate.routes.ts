import { Router } from "express";

import {
  createRateController,
  getRatesController,
  getActiveRateController
} from "../controllers/rate.controller";

import { authenticate } from "../middleware/auth.middleware";

import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

router.use(
  authenticate,
  authorizeRoles("ADMIN")
);

router.post(
  "/",
  createRateController
);

router.get(
  "/",
  getRatesController
);

router.get(
  "/product/:productId/active",
  getActiveRateController
);

export default router;