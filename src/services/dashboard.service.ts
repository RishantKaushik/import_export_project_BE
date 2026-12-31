import { Prisma } from "@prisma/client";

import { prisma } from "../config/database";
import { todayInIndia } from "../utils/india-date";
import { visibleTo, type Viewer } from "../utils/scope";

const MONTHS_SHOWN = 6;
const LICENCE_WARNING_DAYS = 30;
const RECENT_RECEIPTS = 5;

interface EntryTotals {
  total: number;
  thisMonth: number;
  weightThisMonth: string;
  waitingForTrip: number;
  onTheRoad: number;
  toInvoice: number;
  toInvoiceAmount: string;
  challans: number;
  challansThisMonth: number;
  challansOnTheRoad: number;
}

interface TripTotals {
  planned: number;
  onTheRoad: number;
  deliveredThisMonth: number;
  vehiclesOnTrip: number;
  driversOnTrip: number;
}

interface InvoiceTotals {
  open: number;
  overdue: number;
  outstanding: string;
  overdueAmount: string;
  customersWithBalance: number;
}

interface MonthAmount {
  month: string;
  amount: string;
}

export interface RetailerRow {
  id: number;
  name: string;
  isActive: boolean;
  receipts: number;
  trips: number;
  freight: string;
  outstanding: string;
  overdueAmount: string;
}

/** The month of a stored UTC time, as "2026-12", on India's calendar. */
const indiaMonth = (column: Prisma.Sql) =>
  Prisma.sql`to_char(${column} + interval '330 minutes', 'YYYY-MM')`;

/** The last months as "2026-12", oldest first, ending with this one. */
export const recentMonths = (today: Date, count = MONTHS_SHOWN) =>
  Array.from({ length: count }, (_, index) =>
    new Date(
      Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth() - (count - 1 - index),
        1
      )
    )
      .toISOString()
      .slice(0, 7)
  );

/** What each retailer did this month and is still owed. Admin only. */
const retailerRows = (month: string, today: string) =>
  prisma.$queryRaw<RetailerRow[]>`
    SELECT u."id", u."name", u."isActive",
      COALESCE(e."receipts", 0)::int AS "receipts",
      COALESCE(t."trips", 0)::int AS "trips",
      COALESCE(e."freight", 0)::numeric(20, 2)::text AS "freight",
      COALESCE(i."outstanding", 0)::numeric(20, 2)::text AS "outstanding",
      COALESCE(i."overdue", 0)::numeric(20, 2)::text AS "overdueAmount"
    FROM "User" u
    LEFT JOIN (
      SELECT "retailerId", count(*) AS "receipts",
        sum("totalAmount") AS "freight"
      FROM "Entry"
      WHERE "status" = 'ACTIVE'
        AND ${indiaMonth(Prisma.sql`"createdAt"`)} = ${month}
      GROUP BY "retailerId"
    ) e ON e."retailerId" = u."id"
    LEFT JOIN (
      SELECT "retailerId", count(*) AS "trips"
      FROM "Trip"
      WHERE "status" IN ('DISPATCHED', 'DELIVERED')
        AND ${indiaMonth(Prisma.sql`"dispatchedAt"`)} = ${month}
      GROUP BY "retailerId"
    ) t ON t."retailerId" = u."id"
    LEFT JOIN (
      SELECT "retailerId", sum("total" - "amountPaid") AS "outstanding",
        sum("total" - "amountPaid")
          FILTER (WHERE "dueDate" < ${today}::date) AS "overdue"
      FROM "Invoice"
      WHERE "status" = 'ISSUED'
      GROUP BY "retailerId"
    ) i ON i."retailerId" = u."id"
    WHERE u."role" = 'RETAILER'
    ORDER BY COALESCE(e."freight", 0) DESC, u."name", u."id"`;

/** Counts that only the admin manages. */
const adminTotals = async (month: string, today: string) => {
  const now = new Date();
  const [retailers, products, productsWithoutRate] = await Promise.all([
    retailerRows(month, today),
    prisma.product.count({ where: { isActive: true } }),
    prisma.product.count({
      where: {
        isActive: true,
        rates: {
          none: {
            isActive: true,
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }]
          }
        }
      }
    })
  ]);

  return { retailers, products, productsWithoutRate };
};

/**
 * Everything the dashboard shows. Void receipts and cancelled invoices are
 * left out, and a retailer only sees their own records.
 */
export const getDashboard = async (viewer: Viewer) => {
  const scope = visibleTo(viewer);
  const own = (column: Prisma.Sql) =>
    scope.retailerId === undefined
      ? Prisma.empty
      : Prisma.sql`AND ${column} = ${scope.retailerId}`;
  const mine = own(Prisma.sql`"retailerId"`);

  const todayDate = todayInIndia();
  const today = todayDate.toISOString().slice(0, 10);
  const months = recentMonths(todayDate);
  const firstMonth = months[0]!;
  const month = months[months.length - 1]!;
  const licenceLimit = new Date(todayDate);
  licenceLimit.setUTCDate(licenceLimit.getUTCDate() + LICENCE_WARNING_DAYS);

  const createdMonth = indiaMonth(Prisma.sql`"createdAt"`);

  const [
    entryRows,
    tripRows,
    invoiceRows,
    freight,
    payments,
    vehicles,
    drivers,
    licencesExpiring,
    customers,
    customerMonthRows,
    recent,
    admin
  ] = await Promise.all([
    prisma.$queryRaw<EntryTotals[]>`
      SELECT count(*)::int AS "total",
        (count(*) FILTER (WHERE ${createdMonth} = ${month}))::int AS "thisMonth",
        COALESCE(sum("totalWeight") FILTER (WHERE ${createdMonth} = ${month}), 0)::text AS "weightThisMonth",
        (count(*) FILTER (WHERE "tripId" IS NULL AND "orderStatus" = 'PENDING'))::int AS "waitingForTrip",
        (count(*) FILTER (WHERE "orderStatus" = 'DISPATCHED'))::int AS "onTheRoad",
        (count(*) FILTER (WHERE "orderStatus" = 'DELIVERED' AND "invoiceId" IS NULL))::int AS "toInvoice",
        COALESCE(sum("totalAmount") FILTER (WHERE "orderStatus" = 'DELIVERED' AND "invoiceId" IS NULL), 0)::numeric(20, 2)::text AS "toInvoiceAmount",
        count("challanId")::int AS "challans",
        (count("challanId") FILTER (WHERE ${createdMonth} = ${month}))::int AS "challansThisMonth",
        (count("challanId") FILTER (WHERE "orderStatus" = 'DISPATCHED'))::int AS "challansOnTheRoad"
      FROM "Entry" WHERE "status" = 'ACTIVE' ${mine}`,
    prisma.$queryRaw<TripTotals[]>`
      SELECT (count(*) FILTER (WHERE "status" = 'PLANNED'))::int AS "planned",
        (count(*) FILTER (WHERE "status" = 'DISPATCHED'))::int AS "onTheRoad",
        (count(*) FILTER (WHERE "status" = 'DELIVERED' AND ${indiaMonth(Prisma.sql`"deliveredAt"`)} = ${month}))::int AS "deliveredThisMonth",
        (count(DISTINCT "vehicleId") FILTER (WHERE "status" = 'DISPATCHED'))::int AS "vehiclesOnTrip",
        (count(DISTINCT "driverId") FILTER (WHERE "status" = 'DISPATCHED'))::int AS "driversOnTrip"
      FROM "Trip" WHERE TRUE ${mine}`,
    prisma.$queryRaw<InvoiceTotals[]>`
      SELECT count(*)::int AS "open",
        (count(*) FILTER (WHERE "dueDate" < ${today}::date))::int AS "overdue",
        COALESCE(sum("total" - "amountPaid"), 0)::numeric(20, 2)::text AS "outstanding",
        COALESCE(sum("total" - "amountPaid") FILTER (WHERE "dueDate" < ${today}::date), 0)::numeric(20, 2)::text AS "overdueAmount",
        count(DISTINCT "customerId")::int AS "customersWithBalance"
      FROM "Invoice"
      WHERE "status" = 'ISSUED' AND "amountPaid" < "total" ${mine}`,
    prisma.$queryRaw<MonthAmount[]>`
      SELECT ${createdMonth} AS "month",
        sum("totalAmount")::numeric(20, 2)::text AS "amount"
      FROM "Entry"
      WHERE "status" = 'ACTIVE' AND ${createdMonth} >= ${firstMonth} ${mine}
      GROUP BY 1`,
    prisma.$queryRaw<MonthAmount[]>`
      SELECT to_char(p."paidOn", 'YYYY-MM') AS "month",
        sum(p."amount")::numeric(20, 2)::text AS "amount"
      FROM "Payment" p JOIN "Invoice" i ON i."id" = p."invoiceId"
      WHERE p."reversedAt" IS NULL
        AND to_char(p."paidOn", 'YYYY-MM') >= ${firstMonth}
        ${own(Prisma.sql`i."retailerId"`)}
      GROUP BY 1`,
    prisma.vehicle.groupBy({
      by: ["ownership"],
      where: { ...scope, isActive: true },
      _count: { _all: true }
    }),
    prisma.driver.count({ where: { ...scope, isActive: true } }),
    prisma.driver.count({
      where: {
        ...scope,
        isActive: true,
        licenceExpiry: { lte: licenceLimit }
      }
    }),
    prisma.customer.count({ where: { ...scope, isActive: true } }),
    prisma.$queryRaw<{ added: number }[]>`
      SELECT count(*)::int AS "added" FROM "Customer"
      WHERE "isActive" AND ${createdMonth} = ${month} ${mine}`,
    prisma.entry.findMany({
      where: { ...scope, status: "ACTIVE" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: RECENT_RECEIPTS,
      select: {
        id: true,
        receiptNumber: true,
        consignorName: true,
        consigneeName: true,
        fromLocation: true,
        toLocation: true,
        totalWeight: true,
        totalAmount: true,
        orderStatus: true,
        invoiceId: true,
        createdAt: true,
        retailer: { select: { id: true, name: true } }
      }
    }),
    viewer.role === "ADMIN" ? adminTotals(month, today) : null
  ]);

  const { challans, challansThisMonth, challansOnTheRoad, ...receipts } =
    entryRows[0]!;
  const { vehiclesOnTrip, driversOnTrip, ...trips } = tripRows[0]!;
  const { customersWithBalance, ...invoices } = invoiceRows[0]!;
  const amountIn = (rows: MonthAmount[], wanted: string) =>
    rows.find((row) => row.month === wanted)?.amount ?? "0.00";
  const vehicleCount = (ownership: "OWN" | "HIRED") =>
    vehicles.find((row) => row.ownership === ownership)?._count._all ?? 0;

  return {
    month,
    // Oldest first. The last one is this month, up to now.
    months: months.map((name) => ({
      month: name,
      freight: amountIn(freight, name),
      received: amountIn(payments, name)
    })),
    receipts,
    challans: {
      total: challans,
      thisMonth: challansThisMonth,
      onTheRoad: challansOnTheRoad
    },
    trips,
    vehicles: {
      total: vehicleCount("OWN") + vehicleCount("HIRED"),
      own: vehicleCount("OWN"),
      hired: vehicleCount("HIRED"),
      onTrip: vehiclesOnTrip
    },
    drivers: { total: drivers, onTrip: driversOnTrip, licencesExpiring },
    invoices,
    customers: {
      total: customers,
      withBalance: customersWithBalance,
      addedThisMonth: customerMonthRows[0]!.added
    },
    recentReceipts: recent,
    ...(admin ? { admin } : {})
  };
};
