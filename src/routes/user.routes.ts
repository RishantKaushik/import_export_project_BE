import { Router } from "express";

import {
  createUserController,
  getUsersController,
  getUserController,
  updateUserController,
  updateUserStatusController
} from "../controllers/user.controller";

import {
  authenticate
} from "../middleware/auth.middleware";

import {
  authorizeRoles
} from "../middleware/role.middleware";

const router = Router();

router.use(
  authenticate,
  authorizeRoles("ADMIN")
);

router.post(
  "/",
  createUserController
);

router.get(
  "/",
  getUsersController
);

router.get(
  "/:id",
  getUserController
);

router.put(
  "/:id",
  updateUserController
);

router.patch(
  "/:id/status",
  updateUserStatusController
);

export default router;