import { Router } from "express";
import authRoutes from "./auth.routes";
import userRoutes from "./user.routes";
import productRoutes from "./product.routes";
import rateRoutes from "./rate.routes";
import entryRoutes from "./entry.routes";
import challanRoutes from "./challan.routes";
import profileRoutes from "./profile.routes";
import { getDashboardSummary } from "../controllers/dashboard.controller";
import { authenticate } from "../middleware/auth.middleware";
import { customerRoutes, invoiceRoutes } from "./billing.routes";
import {
  driverRoutes,
  tripRoutes,
  vehicleRoutes
} from "./transport.routes";

export const router = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Import Export Project API"
  });
});

router.use(
  "/auth",
  authRoutes
);
router.use(
  "/users",
  userRoutes
);
router.use(
  "/products",
  productRoutes
);
router.use(
  "/rates",
  rateRoutes
);
router.use(
  "/entries",
  entryRoutes
);
router.use("/profile", profileRoutes);
router.use("/challans", challanRoutes);

router.get("/dashboard", authenticate, getDashboardSummary);
router.use("/vehicles", authenticate, vehicleRoutes);
router.use("/drivers", authenticate, driverRoutes);
router.use("/trips", authenticate, tripRoutes);
router.use("/customers", authenticate, customerRoutes);
router.use("/invoices", authenticate, invoiceRoutes);

