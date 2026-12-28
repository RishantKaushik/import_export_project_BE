import { Router } from "express";

import {
  changePasswordController,
  loginController,
  meController
} from "../controllers/auth.controller";

import {
  authenticate
} from "../middleware/auth.middleware";

import {
  accountLoginLimit,
  addressLoginLimit
} from "../middleware/login-limit.middleware";

const router = Router();

router.post(
  "/login",
  addressLoginLimit,
  accountLoginLimit,
  loginController
);

router.get(
  "/me",
  authenticate,
  meController
);

router.post(
  "/change-password",
  authenticate,
  changePasswordController
);

export default router;