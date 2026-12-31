import type { Prisma, TripStatus } from "@prisma/client";

import { prisma } from "../config/database";
import { AppError } from "../utils/app-error";
import {
  contains,
  pageOf,
  pagination,
  type ListQuery
} from "../utils/list";
import { visibleTo, type Viewer } from "../utils/scope";
import { nextNumber } from "./document-number.service";

/*
 * PLANNED -> DISPATCHED -> DELIVERED
 *    \-> CANCELLED
 *
 * The order status of the receipts on a trip follows the trip.
 */

type Tx = Prisma.TransactionClient;

export interface TripInput {
  vehicleId: number;
  driverId: number;
  fromLocation: string;
  toLocation: string;
  plannedDate?: Date | null;
  hireAmount?: number | null;
  advancePaid?: number | null;
  notes?: string | null;
}

const tripDetails = {
  retailer: { select: { id: true, name: true } },
  vehicle: true,
  driver: true,
  entries: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      receiptNumber: true,
      consignorName: true,
      consigneeName: true,
      fromLocation: true,
      toLocation: true,
      totalWeight: true,
      totalAmount: true,
      orderStatus: true
    }
  }
} as const satisfies Prisma.TripInclude;

/** Changes to one trip run one after the other. */
const lockTrip = async (tx: Tx, id: number, retailerId: number) => {
  await tx.$queryRaw`SELECT "id" FROM "Trip" WHERE "id" = ${id} FOR UPDATE`;

  const trip = await tx.trip.findFirst({ where: { id, retailerId } });

  if (!trip) {
    throw new AppError(404, "Trip not found");
  }

  return trip;
};

const assertStatus = (
  actual: TripStatus,
  expected: TripStatus,
  message: string
) => {
  if (actual !== expected) {
    throw new AppError(409, message);
  }
};

/** Checks the vehicle, driver and hire amounts of a trip. */
const checkInput = async (
  tx: Tx,
  retailerId: number,
  data: TripInput,
  current?: { vehicleId: number; driverId: number }
): Promise<TripInput> => {
  const vehicle = await tx.vehicle.findFirst({
    where: { id: data.vehicleId, retailerId }
  });
  const driver = await tx.driver.findFirst({
    where: { id: data.driverId, retailerId }
  });

  if (
    !vehicle ||
    (!vehicle.isActive && vehicle.id !== current?.vehicleId)
  ) {
    throw new AppError(400, "Choose an active vehicle");
  }

  if (!driver || (!driver.isActive && driver.id !== current?.driverId)) {
    throw new AppError(400, "Choose an active driver");
  }

  if (vehicle.ownership === "OWN") {
    return { ...data, hireAmount: null, advancePaid: null };
  }

  if ((data.advancePaid ?? 0) > (data.hireAmount ?? 0)) {
    throw new AppError(
      400,
      "The advance cannot be more than the hire amount"
    );
  }

  return data;
};

export const listTrips = async (
  viewer: Viewer,
  query: ListQuery & { status?: TripStatus }
) => {
  const search = contains(query.search);
  const where: Prisma.TripWhereInput = {
    ...visibleTo(viewer),
    status: query.status,
    ...(search
      ? {
          OR: [
            { tripNo: search },
            { fromLocation: search },
            { toLocation: search },
            { vehicle: { vehicleNo: search } },
            { driver: { name: search } }
          ]
        }
      : {})
  };

  const [trips, total] = await prisma.$transaction([
    prisma.trip.findMany({
      where,
      orderBy: { id: "desc" },
      include: {
        retailer: { select: { id: true, name: true } },
        vehicle: { select: { vehicleNo: true, ownership: true } },
        driver: { select: { name: true } },
        _count: { select: { entries: true } }
      },
      ...pageOf(query)
    }),
    prisma.trip.count({ where })
  ]);

  return { items: trips, pagination: pagination(query, total) };
};

export const getTrip = async (id: number, viewer: Viewer) => {
  const trip = await prisma.trip.findFirst({
    where: { id, ...visibleTo(viewer) },
    include: tripDetails
  });

  if (!trip) {
    throw new AppError(404, "Trip not found");
  }

  return trip;
};

export const createTrip = (retailerId: number, data: TripInput) =>
  prisma.$transaction(async (tx) => {
    const checked = await checkInput(tx, retailerId, data);

    return tx.trip.create({
      data: {
        ...checked,
        retailerId,
        tripNo: await nextNumber(tx, retailerId, "TRIP")
      },
      include: tripDetails
    });
  });

export const updateTrip = (
  id: number,
  retailerId: number,
  data: TripInput
) =>
  prisma.$transaction(async (tx) => {
    const trip = await lockTrip(tx, id, retailerId);

    if (trip.status === "CANCELLED") {
      throw new AppError(409, "A cancelled trip cannot be changed");
    }

    // On the road, only the hire amounts and notes may still change.
    if (
      trip.status !== "PLANNED" &&
      (trip.vehicleId !== data.vehicleId ||
        trip.driverId !== data.driverId ||
        trip.fromLocation !== data.fromLocation ||
        trip.toLocation !== data.toLocation)
    ) {
      throw new AppError(
        409,
        "The vehicle, driver and route cannot change after dispatch"
      );
    }

    return tx.trip.update({
      where: { id },
      data: await checkInput(tx, retailerId, data, trip),
      include: tripDetails
    });
  });

export const addReceipts = (
  id: number,
  retailerId: number,
  entryIds: number[]
) =>
  prisma.$transaction(async (tx) => {
    const trip = await lockTrip(tx, id, retailerId);
    assertStatus(
      trip.status,
      "PLANNED",
      "Receipts can only be added to a planned trip"
    );

    const ids = [...new Set(entryIds)];
    const { count } = await tx.entry.updateMany({
      where: {
        id: { in: ids },
        retailerId,
        tripId: null,
        status: "ACTIVE"
      },
      data: { tripId: id }
    });

    if (count !== ids.length) {
      throw new AppError(
        409,
        "A receipt is void, already on a trip, or does not exist"
      );
    }

    return tx.trip.findUniqueOrThrow({
      where: { id },
      include: tripDetails
    });
  });

export const removeReceipt = (
  id: number,
  retailerId: number,
  entryId: number
) =>
  prisma.$transaction(async (tx) => {
    const trip = await lockTrip(tx, id, retailerId);
    assertStatus(
      trip.status,
      "PLANNED",
      "Receipts can only be removed from a planned trip"
    );

    const { count } = await tx.entry.updateMany({
      where: { id: entryId, tripId: id },
      data: { tripId: null }
    });

    if (count === 0) {
      throw new AppError(404, "The receipt is not on this trip");
    }

    return tx.trip.findUniqueOrThrow({
      where: { id },
      include: tripDetails
    });
  });

export const dispatchTrip = (id: number, retailerId: number) =>
  prisma.$transaction(async (tx) => {
    const trip = await lockTrip(tx, id, retailerId);
    assertStatus(
      trip.status,
      "PLANNED",
      "Only a planned trip can be dispatched"
    );

    // Locking both stops two trips from leaving with the same truck or
    // driver at the same moment.
    await tx.$queryRaw`SELECT "id" FROM "Vehicle" WHERE "id" = ${trip.vehicleId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Driver" WHERE "id" = ${trip.driverId} FOR UPDATE`;

    const busy = await tx.trip.findFirst({
      where: {
        status: "DISPATCHED",
        OR: [{ vehicleId: trip.vehicleId }, { driverId: trip.driverId }]
      }
    });

    if (busy) {
      throw new AppError(
        409,
        `The ${
          busy.vehicleId === trip.vehicleId ? "vehicle" : "driver"
        } is still on trip ${busy.tripNo}`
      );
    }

    const { vehicleNo } = await tx.vehicle.findUniqueOrThrow({
      where: { id: trip.vehicleId }
    });
    const { name: driverName } = await tx.driver.findUniqueOrThrow({
      where: { id: trip.driverId }
    });

    // The receipt and challan show the truck that really carries the goods.
    const { count } = await tx.entry.updateMany({
      where: { tripId: id },
      data: { orderStatus: "DISPATCHED", truckNo: vehicleNo }
    });

    if (count === 0) {
      throw new AppError(400, "Add at least one receipt first");
    }

    await tx.challan.updateMany({
      where: { entry: { tripId: id } },
      data: { truckNo: vehicleNo, driverName }
    });

    return tx.trip.update({
      where: { id },
      data: { status: "DISPATCHED", dispatchedAt: new Date() },
      include: tripDetails
    });
  });

export const deliverTrip = (id: number, retailerId: number) =>
  prisma.$transaction(async (tx) => {
    const trip = await lockTrip(tx, id, retailerId);
    assertStatus(
      trip.status,
      "DISPATCHED",
      "Only a dispatched trip can be delivered"
    );

    await tx.entry.updateMany({
      where: { tripId: id },
      data: { orderStatus: "DELIVERED" }
    });

    return tx.trip.update({
      where: { id },
      data: { status: "DELIVERED", deliveredAt: new Date() },
      include: tripDetails
    });
  });

export const cancelTrip = (id: number, retailerId: number) =>
  prisma.$transaction(async (tx) => {
    const trip = await lockTrip(tx, id, retailerId);
    assertStatus(
      trip.status,
      "PLANNED",
      "Only a planned trip can be cancelled"
    );

    // Its receipts can go on another trip.
    await tx.entry.updateMany({
      where: { tripId: id },
      data: { tripId: null }
    });

    return tx.trip.update({
      where: { id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
      include: tripDetails
    });
  });
