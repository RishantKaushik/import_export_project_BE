import { Router } from "express";

import {
  createProductController,
  getProductsController,
  getProductController,
  updateProductController,
  updateProductStatusController
} from "../controllers/product.controller";

import { authenticate } from "../middleware/auth.middleware";

import { authorizeRoles } from "../middleware/role.middleware";

const router = Router();

// router.use(
//   authenticate,
//   authorizeRoles("ADMIN")
// );

router.use(
  authenticate
);

router.post(
  "/",
  createProductController
);

router.get(
  "/",
    authorizeRoles("ADMIN", "RETAILER"),
  getProductsController
);

router.get(
  "/:id",
    authorizeRoles("ADMIN", "RETAILER"),
  getProductController
);

router.put(
  "/:id",
  updateProductController
);

router.patch(
  "/:id/status",
  updateProductStatusController
);


export default router;