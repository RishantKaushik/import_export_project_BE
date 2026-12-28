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

export type CustomerInput = Omit<
  Prisma.CustomerUncheckedCreateInput,
  "retailerId"
>;

export const listCustomers = async (
  viewer: Viewer,
  query: ListQuery & { active?: boolean }
) => {
  const search = contains(query.search);
  const where: Prisma.CustomerWhereInput = {
    ...visibleTo(viewer),
    isActive: query.active,
    ...(search
      ? { OR: [{ name: search }, { gstNo: search }, { mobile: search }] }
      : {})
  };

  const [customers, total] = await prisma.$transaction([
    prisma.customer.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: { retailer: { select: { id: true, name: true } } },
      ...pageOf(query)
    }),
    prisma.customer.count({ where })
  ]);

  const sums = await prisma.invoice.groupBy({
    by: ["customerId"],
    where: {
      status: "ISSUED",
      customerId: { in: customers.map((customer) => customer.id) }
    },
    _sum: { total: true, amountPaid: true }
  });
  const outstanding = new Map(
    sums.map(({ customerId, _sum }) => [
      customerId,
      _sum.total!.sub(_sum.amountPaid!)
    ])
  );

  return {
    items: customers.map((customer) => ({
      ...customer,
      outstanding: outstanding.get(customer.id)?.toFixed(2) ?? "0.00"
    })),
    pagination: pagination(query, total)
  };
};

const assertFree = async (
  retailerId: number,
  name: string,
  ownId?: number
) => {
  const existing = await prisma.customer.findFirst({
    where: { retailerId, name: { equals: name, mode: "insensitive" } }
  });

  if (existing && existing.id !== ownId) {
    throw new AppError(409, `Customer ${existing.name} already exists`);
  }
};

export const createCustomer = async (
  retailerId: number,
  data: CustomerInput
) => {
  await assertFree(retailerId, data.name);

  return prisma.customer.create({ data: { ...data, retailerId } });
};

const assertOwn = async (id: number, retailerId: number) => {
  if (!(await prisma.customer.findFirst({ where: { id, retailerId } }))) {
    throw new AppError(404, "Customer not found");
  }
};

export const updateCustomer = async (
  id: number,
  retailerId: number,
  data: CustomerInput
) => {
  await assertOwn(id, retailerId);
  await assertFree(retailerId, data.name, id);

  return prisma.customer.update({ where: { id }, data });
};

export const setCustomerStatus = async (
  id: number,
  retailerId: number,
  isActive: boolean
) => {
  await assertOwn(id, retailerId);

  return prisma.customer.update({ where: { id }, data: { isActive } });
};
