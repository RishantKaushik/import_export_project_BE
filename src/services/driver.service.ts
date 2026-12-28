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

export type DriverInput = Omit<
  Prisma.DriverUncheckedCreateInput,
  "retailerId"
>;

export const listDrivers = async (
  viewer: Viewer,
  query: ListQuery & { active?: boolean }
) => {
  const search = contains(query.search);
  const where: Prisma.DriverWhereInput = {
    ...visibleTo(viewer),
    isActive: query.active,
    ...(search
      ? {
          OR: [
            { name: search },
            { mobile: search },
            { licenceNo: search }
          ]
        }
      : {})
  };

  const [drivers, total] = await prisma.$transaction([
    prisma.driver.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: { retailer: { select: { id: true, name: true } } },
      ...pageOf(query)
    }),
    prisma.driver.count({ where })
  ]);

  return { items: drivers, pagination: pagination(query, total) };
};

export const createDriver = (retailerId: number, data: DriverInput) =>
  prisma.driver.create({ data: { ...data, retailerId } });

const assertOwn = async (id: number, retailerId: number) => {
  if (!(await prisma.driver.findFirst({ where: { id, retailerId } }))) {
    throw new AppError(404, "Driver not found");
  }
};

export const updateDriver = async (
  id: number,
  retailerId: number,
  data: DriverInput
) => {
  await assertOwn(id, retailerId);

  return prisma.driver.update({ where: { id }, data });
};

export const setDriverStatus = async (
  id: number,
  retailerId: number,
  isActive: boolean
) => {
  await assertOwn(id, retailerId);

  return prisma.driver.update({ where: { id }, data: { isActive } });
};
