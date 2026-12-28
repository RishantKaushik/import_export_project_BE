import type { Prisma } from "@prisma/client";

import { prisma } from "../config/database";
import { AppError } from "../utils/app-error";
import {
  contains,
  pageOf,
  pagination,
  type ListQuery
} from "../utils/list";
import { visibleTo, type Viewer } from "../utils/scope";

export type VehicleInput = Omit<
  Prisma.VehicleUncheckedCreateInput,
  "retailerId"
>;

const assertFree = async (
  retailerId: number,
  vehicleNo: string,
  ownId?: number
) => {
  const existing = await prisma.vehicle.findUnique({
    where: { retailerId_vehicleNo: { retailerId, vehicleNo } }
  });

  if (existing && existing.id !== ownId) {
    throw new AppError(409, `Vehicle ${vehicleNo} already exists`);
  }
};

/** Own vehicles have no outside owner. */
const clean = (data: VehicleInput): VehicleInput =>
  data.ownership === "OWN"
    ? { ...data, ownerName: null, ownerMobile: null }
    : data;

export const listVehicles = async (
  viewer: Viewer,
  query: ListQuery & { active?: boolean }
) => {
  const search = contains(query.search);
  const where: Prisma.VehicleWhereInput = {
    ...visibleTo(viewer),
    isActive: query.active,
    ...(search
      ? { OR: [{ vehicleNo: search }, { ownerName: search }] }
      : {})
  };

  const [vehicles, total] = await prisma.$transaction([
    prisma.vehicle.findMany({
      where,
      orderBy: [{ vehicleNo: "asc" }, { id: "asc" }],
      include: { retailer: { select: { id: true, name: true } } },
      ...pageOf(query)
    }),
    prisma.vehicle.count({ where })
  ]);

  return { items: vehicles, pagination: pagination(query, total) };
};

export const createVehicle = async (
  retailerId: number,
  data: VehicleInput
) => {
  await assertFree(retailerId, data.vehicleNo);

  return prisma.vehicle.create({ data: { ...clean(data), retailerId } });
};

const findOwn = async (id: number, retailerId: number) => {
  const vehicle = await prisma.vehicle.findFirst({
    where: { id, retailerId }
  });

  if (!vehicle) {
    throw new AppError(404, "Vehicle not found");
  }

  return vehicle;
};

export const updateVehicle = async (
  id: number,
  retailerId: number,
  data: VehicleInput
) => {
  const vehicle = await findOwn(id, retailerId);
  await assertFree(retailerId, data.vehicleNo, id);

  // Trips keep their vehicle, so a change here would rewrite history.
  if (
    vehicle.vehicleNo !== data.vehicleNo ||
    vehicle.ownership !== data.ownership
  ) {
    const trips = await prisma.trip.count({ where: { vehicleId: id } });

    if (trips > 0) {
      throw new AppError(
        409,
        "This vehicle was used on a trip, so its number and ownership cannot change. Switch it off and add a new one."
      );
    }
  }

  return prisma.vehicle.update({ where: { id }, data: clean(data) });
};

export const setVehicleStatus = async (
  id: number,
  retailerId: number,
  isActive: boolean
) => {
  await findOwn(id, retailerId);

  return prisma.vehicle.update({ where: { id }, data: { isActive } });
};
