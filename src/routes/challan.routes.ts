import { Router } from "express";

import {
  createChallanController,
  updateChallanController
} from "../controllers/challan.controller";

import { authenticate } from "../middleware/auth.middleware";

const router = Router();

router.post(
  "/",
  authenticate,
  createChallanController
);

router.put(
  "/:id",
  authenticate,
  updateChallanController
);

export default router;