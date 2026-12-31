import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { startApi, unique } from "./helpers";

let api: Awaited<ReturnType<typeof startApi>>;
type Account = Awaited<ReturnType<typeof api.createUser>>;
let admin: Account;
let owner: Account;
let other: Account;
let productId: number;

before(async () => {
  api = await startApi();
  admin = await api.createUser("ADMIN");
  owner = await api.createUser("RETAILER");
  other = await api.createUser("RETAILER");
  productId = (
    await api.call("POST", "/products", admin.token, {
      name: unique("Product "),
      ratePerKg: 10
    })
  ).body.data.id;
});

after(() => api.stop());

const post = async (path: string, body: object = {}) => {
  const result = await api.call("POST", path, owner.token, body);
  assert.ok(result.status < 300, `${path}: ${result.body.message}`);
  return result.body.data;
};

const dashboard = async (account: Account) => {
  const result = await api.call("GET", "/dashboard", account.token);
  assert.equal(result.status, 200, result.body.message);
  return result.body.data;
};

const receipt = () =>
  post("/entries", {
    consignorName: "Sender",
    consigneeName: "Receiver",
    fromLocation: "Pune",
    toLocation: "Delhi",
    truckNo: "TYPED",
    paymentType: "PAID",
    items: [{ productId, weightKg: 100 }]
  });

const indiaDate = (days = 0) =>
  new Date(Date.now() + 5.5 * 3600_000 + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

test("the dashboard needs a login", async () => {
  assert.equal((await api.call("GET", "/dashboard")).status, 401);
});

test("a new retailer sees zeros and no admin figures", async () => {
  const data = await dashboard(other);

  assert.equal(data.months.length, 6);
  assert.equal(data.months[5].month, indiaDate().slice(0, 7));
  assert.equal(data.months[5].freight, "0.00");
  assert.equal(data.receipts.total, 0);
  assert.equal(data.invoices.outstanding, "0.00");
  assert.deepEqual(data.recentReceipts, []);
  assert.equal("admin" in data, false);
});

test("the figures follow receipts, trips, invoices and payments", async () => {
  const [carried, waiting, voided] = [
    await receipt(),
    await receipt(),
    await receipt()
  ];
  await post(`/entries/${voided.id}/void`, { reason: "Wrong weight" });

  // Two months old, one minute after midnight in India: still the day
  // before in UTC.
  const old = await receipt();
  const [year, month] = indiaDate().split("-").map(Number);
  await api.prisma.entry.update({
    where: { id: old.id },
    data: {
      createdAt: new Date(
        Date.UTC(year!, month! - 3, 1, 0, 1) - 5.5 * 3600_000
      )
    }
  });

  const vehicle = await post("/vehicles", {
    vehicleNo: `MH12${unique("").toUpperCase()}`,
    ownership: "OWN"
  });
  const driver = await post("/drivers", {
    name: unique("Driver "),
    licenceExpiry: indiaDate(10)
  });
  const trip = await post("/trips", {
    vehicleId: vehicle.id,
    driverId: driver.id,
    fromLocation: "Pune",
    toLocation: "Delhi"
  });
  await post(`/trips/${trip.id}/receipts`, { entryIds: [carried.id] });
  await post(`/trips/${trip.id}/dispatch`);

  let data = await dashboard(owner);
  assert.equal(data.receipts.total, 3, "the void receipt is left out");
  assert.equal(data.receipts.thisMonth, 2);
  assert.equal(data.receipts.waitingForTrip, 2);
  assert.equal(data.months[5].freight, "2000.00");
  assert.equal(data.months[3].freight, "1000.00", "month in India");
  assert.equal(data.trips.onTheRoad, 1);
  assert.equal(data.challans.onTheRoad, 1);
  assert.deepEqual(data.vehicles, { total: 1, own: 1, hired: 0, onTrip: 1 });
  assert.deepEqual(data.drivers, {
    total: 1,
    onTrip: 1,
    licencesExpiring: 1
  });

  await post(`/trips/${trip.id}/deliver`);
  data = await dashboard(owner);
  assert.equal(data.trips.deliveredThisMonth, 1);
  assert.equal(data.receipts.toInvoice, 1);
  assert.equal(data.receipts.toInvoiceAmount, "1000.00");

  const customer = await post("/customers", { name: unique("Customer ") });
  const invoice = await post("/invoices", {
    customerId: customer.id,
    entryIds: [carried.id],
    taxType: "IGST",
    gstRate: 5
  });
  await post(`/invoices/${invoice.id}/payments`, {
    amount: 50,
    method: "CASH",
    paidOn: indiaDate()
  });
  const wrong = await post(`/invoices/${invoice.id}/payments`, {
    amount: 500,
    method: "CASH",
    paidOn: indiaDate()
  });
  await post(
    `/invoices/${invoice.id}/payments/${wrong.payments.at(-1).id}/reverse`,
    { reason: "Typed wrong" }
  );
  await api.prisma.invoice.update({
    where: { id: invoice.id },
    data: { dueDate: new Date(indiaDate(-1)) }
  });

  data = await dashboard(owner);
  assert.equal(data.receipts.toInvoice, 0);
  assert.equal(data.months[5].received, "50.00", "without the reversed one");
  assert.deepEqual(data.invoices, {
    open: 1,
    overdue: 1,
    outstanding: "1000.00",
    overdueAmount: "1000.00"
  });
  assert.deepEqual(data.customers, {
    total: 1,
    withBalance: 1,
    addedThisMonth: 1
  });
  assert.equal(data.recentReceipts[0].id, waiting.id);

  // An invoice due today is not late.
  await api.prisma.invoice.update({
    where: { id: invoice.id },
    data: { dueDate: new Date(indiaDate()) }
  });
  assert.equal((await dashboard(owner)).invoices.overdue, 0);
});

test("other retailers see nothing of it, the admin sees each retailer", async () => {
  assert.equal((await dashboard(other)).receipts.total, 0);

  const { admin: totals } = await dashboard(admin);
  const row = totals.retailers.find((r: any) => r.id === owner.id);

  assert.equal(row.receipts, 2);
  assert.equal(row.trips, 1);
  assert.equal(row.freight, "2000.00");
  assert.equal(row.outstanding, "1000.00");
  assert.ok(totals.retailers.some((r: any) => r.id === other.id));
  assert.ok(totals.products >= 1);
});
