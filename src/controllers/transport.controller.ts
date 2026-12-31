import type { Request, Response } from "express";
import { z } from "zod";

import {
  createDriver,
  listDrivers,
  setDriverStatus,
  updateDriver
} from "../services/driver.service";
import * as trips from "../services/trip.service";
import {
  createVehicle,
  listVehicles,
  setVehicleStatus,
  updateVehicle
} from "../services/vehicle.service";
import { listQuery, queryFlag } from "../utils/list";
import {
  dateSchema,
  idSchema,
  mobileSchema,
  moneySchema,
  optionalText,
  parseId,
  weightSchema
} from "../utils/validation";

/*
 * Vehicles, drivers and trips. Express passes a rejected promise to the
 * error middleware, so these handlers need no try/catch.
 */

const activeListQuery = listQuery.extend({ active: queryFlag });
const statusBody = z.object({ isActive: z.boolean() });

const vehicleBody = z.object({
  // "mh 12 ab-1234" and "MH12AB1234" are the same vehicle.
  vehicleNo: z
    .string()
    .transform((value) => value.toUpperCase().replace(/[\s-]/g, ""))
    .pipe(
      z
        .string()
        .regex(/^[A-Z0-9]{4,15}$/, "Enter a valid vehicle number")
    ),
  ownership: z.enum(["OWN", "HIRED"]),
  ownerName: optionalText(z.string().trim().max(150)),
  ownerMobile: optionalText(mobileSchema),
  capacityKg: weightSchema.nullable().optional()
});

export const getVehicles = async (req: Request, res: Response) => {
  const query = activeListQuery.parse(req.query);

  res.json({ success: true, data: await listVehicles(req.user, query) });
};

export const postVehicle = async (req: Request, res: Response) => {
  const data = vehicleBody.parse(req.body);

  res
    .status(201)
    .json({ success: true, data: await createVehicle(req.user.id, data) });
};

export const putVehicle = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "vehicle ID");
  const data = vehicleBody.parse(req.body);

  res.json({
    success: true,
    data: await updateVehicle(id, req.user.id, data)
  });
};

export const patchVehicleStatus = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "vehicle ID");
  const { isActive } = statusBody.parse(req.body);

  res.json({
    success: true,
    data: await setVehicleStatus(id, req.user.id, isActive)
  });
};

const driverBody = z.object({
  name: z.string().trim().min(2).max(150),
  mobile: optionalText(mobileSchema),
  licenceNo: optionalText(z.string().trim().max(30)),
  licenceExpiry: optionalText(dateSchema)
});

export const getDrivers = async (req: Request, res: Response) => {
  const query = activeListQuery.parse(req.query);

  res.json({ success: true, data: await listDrivers(req.user, query) });
};

export const postDriver = async (req: Request, res: Response) => {
  const data = driverBody.parse(req.body);

  res
    .status(201)
    .json({ success: true, data: await createDriver(req.user.id, data) });
};

export const putDriver = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "driver ID");
  const data = driverBody.parse(req.body);

  res.json({
    success: true,
    data: await updateDriver(id, req.user.id, data)
  });
};

export const patchDriverStatus = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "driver ID");
  const { isActive } = statusBody.parse(req.body);

  res.json({
    success: true,
    data: await setDriverStatus(id, req.user.id, isActive)
  });
};

const tripBody = z.object({
  vehicleId: idSchema,
  driverId: idSchema,
  fromLocation: z.string().trim().min(1).max(150),
  toLocation: z.string().trim().min(1).max(150),
  plannedDate: optionalText(dateSchema),
  hireAmount: moneySchema.nullable().optional(),
  advancePaid: moneySchema.nullable().optional(),
  notes: optionalText(z.string().trim().max(1000))
});

const tripListQuery = listQuery.extend({
  status: z
    .enum(["PLANNED", "DISPATCHED", "DELIVERED", "CANCELLED"])
    .optional()
});

export const getTrips = async (req: Request, res: Response) => {
  const query = tripListQuery.parse(req.query);

  res.json({ success: true, data: await trips.listTrips(req.user, query) });
};

export const getTripById = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "trip ID");

  res.json({ success: true, data: await trips.getTrip(id, req.user) });
};

export const postTrip = async (req: Request, res: Response) => {
  const data = tripBody.parse(req.body);

  res.status(201).json({
    success: true,
    data: await trips.createTrip(req.user.id, data)
  });
};

export const putTrip = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "trip ID");
  const data = tripBody.parse(req.body);

  res.json({
    success: true,
    data: await trips.updateTrip(id, req.user.id, data)
  });
};

export const postTripReceipts = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "trip ID");
  const { entryIds } = z
    .object({ entryIds: z.array(idSchema).min(1).max(200) })
    .parse(req.body);

  res.json({
    success: true,
    data: await trips.addReceipts(id, req.user.id, entryIds)
  });
};

export const deleteTripReceipt = async (req: Request, res: Response) => {
  const id = parseId(req.params.id, "trip ID");
  const entryId = parseId(req.params.entryId, "entry ID");

  res.json({
    success: true,
    data: await trips.removeReceipt(id, req.user.id, entryId)
  });
};

const changeStatus =
  (change: (id: number, retailerId: number) => Promise<unknown>) =>
  async (req: Request, res: Response) => {
    const id = parseId(req.params.id, "trip ID");

    res.json({ success: true, data: await change(id, req.user.id) });
  };

export const postTripDispatch = changeStatus(trips.dispatchTrip);
export const postTripDeliver = changeStatus(trips.deliverTrip);
export const postTripCancel = changeStatus(trips.cancelTrip);
