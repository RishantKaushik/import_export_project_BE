import { Router } from "express";

import * as transport from "../controllers/transport.controller";
import { authorizeRoles } from "../middleware/role.middleware";

// Each retailer manages their own records. The admin can only look.
const manage = authorizeRoles("RETAILER");

export const vehicleRoutes = Router();
vehicleRoutes.get("/", transport.getVehicles);
vehicleRoutes.post("/", manage, transport.postVehicle);
vehicleRoutes.put("/:id", manage, transport.putVehicle);
vehicleRoutes.patch("/:id/status", manage, transport.patchVehicleStatus);

export const driverRoutes = Router();
driverRoutes.get("/", transport.getDrivers);
driverRoutes.post("/", manage, transport.postDriver);
driverRoutes.put("/:id", manage, transport.putDriver);
driverRoutes.patch("/:id/status", manage, transport.patchDriverStatus);

export const tripRoutes = Router();
tripRoutes.get("/", transport.getTrips);
tripRoutes.get("/:id", transport.getTripById);
tripRoutes.post("/", manage, transport.postTrip);
tripRoutes.put("/:id", manage, transport.putTrip);
tripRoutes.post("/:id/receipts", manage, transport.postTripReceipts);
tripRoutes.delete(
  "/:id/receipts/:entryId",
  manage,
  transport.deleteTripReceipt
);
tripRoutes.post("/:id/dispatch", manage, transport.postTripDispatch);
tripRoutes.post("/:id/deliver", manage, transport.postTripDeliver);
tripRoutes.post("/:id/cancel", manage, transport.postTripCancel);
