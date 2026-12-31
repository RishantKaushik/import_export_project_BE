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

const post = async (path: string, body?: object, token = owner.token) =>
  api.call("POST", path, token, body);

const made = async (path: string, body: object, token = owner.token) => {
  const result = await post(path, body, token);
  assert.equal(result.status, 201, result.body.message);
  return result.body.data;
};

const vehicleNo = () => `MH12${unique("").toUpperCase()}`;

const newVehicle = (extra: object = {}) =>
  made("/vehicles", { vehicleNo: vehicleNo(), ownership: "OWN", ...extra });

const newDriver = () => made("/drivers", { name: unique("Driver ") });

const newReceipt = (extra: object = {}, token = owner.token) =>
  made(
    "/entries",
    {
      consignorName: "Sender",
      consigneeName: "Receiver",
      fromLocation: "Pune",
      toLocation: "Delhi",
      truckNo: "TYPED",
      paymentType: "PAID",
      items: [{ productId, weightKg: 100 }],
      ...extra
    },
    token
  );

const newTrip = async (extra: object = {}) =>
  made("/trips", {
    vehicleId: (await newVehicle()).id,
    driverId: (await newDriver()).id,
    fromLocation: "Pune",
    toLocation: "Delhi",
    ...extra
  });

const addToTrip = async (tripId: number, ...entryIds: number[]) =>
  post(`/trips/${tripId}/receipts`, { entryIds });

const receipt = async (number: string) =>
  (await api.call("GET", `/entries/receipt/${number}`, owner.token)).body
    .data;

const newCustomer = (extra: object = {}) =>
  made("/customers", { name: unique("Customer "), ...extra });

const invoiceBody = (
  customerId: number,
  entryIds: number[],
  extra: object = {}
) => ({ customerId, entryIds, taxType: "CGST_SGST", gstRate: 5, ...extra });

const today = () =>
  new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

test("a trip moves its receipts through dispatch and delivery", async () => {
  const vehicle = await newVehicle();
  const driver = await newDriver();
  const trip = await newTrip({ vehicleId: vehicle.id, driverId: driver.id });
  const first = await newReceipt();
  const path = `/trips/${trip.id}`;

  assert.match(trip.tripNo, /^TRIP\/\d{5}$/);
  assert.equal((await post(`${path}/dispatch`)).status, 400, "empty trip");
  assert.equal((await post(`${path}/deliver`)).status, 409, "too early");

  assert.equal((await addToTrip(trip.id, first.id)).status, 200);
  assert.equal((await post(`${path}/dispatch`)).status, 200);

  let saved = await receipt(first.receiptNumber);
  assert.equal(saved.orderStatus, "DISPATCHED");
  assert.equal(saved.truckNo, vehicle.vehicleNo);
  assert.equal(saved.challan.truckNo, vehicle.vehicleNo);
  assert.equal(saved.challan.driverName, driver.name);

  const newTruck = await api.call("PUT", `/entries/${first.id}`, owner.token, {
    truckNo: "OTHER"
  });
  assert.equal(newTruck.status, 409, "truck set by the trip");

  assert.equal((await post(`${path}/dispatch`)).status, 409, "twice");
  assert.equal((await post(`${path}/cancel`)).status, 409, "on the road");
  assert.equal(
    (await post(`/entries/${first.id}/void`, { reason: "x" })).status,
    409,
    "void on the road"
  );

  const delivered = await post(`${path}/deliver`);
  assert.equal(delivered.body.data.status, "DELIVERED");
  saved = await receipt(first.receiptNumber);
  assert.equal(saved.orderStatus, "DELIVERED");
});

test("a receipt can be on one trip only", async () => {
  const [one, two] = [await newTrip(), await newTrip()];
  const entry = await newReceipt();

  const results = await Promise.all([
    addToTrip(one.id, entry.id),
    addToTrip(two.id, entry.id)
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
});

test("cancelling a trip, or removing or voiding a receipt, frees it", async () => {
  const trip = await newTrip();
  const [a, b, c] = [
    await newReceipt(),
    await newReceipt(),
    await newReceipt()
  ];
  await addToTrip(trip.id, a.id, b.id, c.id);

  const removed = await api.call(
    "DELETE",
    `/trips/${trip.id}/receipts/${a.id}`,
    owner.token
  );
  assert.equal(removed.body.data.entries.length, 2);

  await post(`/entries/${b.id}/void`, { reason: "Mistake" });
  await post(`/trips/${trip.id}/cancel`);

  for (const entry of [a, b, c]) {
    assert.equal((await receipt(entry.receiptNumber)).trip, null);
  }
});

test("a truck or driver cannot be on the road twice", async () => {
  const vehicleId = (await newVehicle()).id;
  const trips = [await newTrip({ vehicleId }), await newTrip({ vehicleId })];

  for (const trip of trips) {
    await addToTrip(trip.id, (await newReceipt()).id);
  }

  const results = await Promise.all(
    trips.map((trip) => post(`/trips/${trip.id}/dispatch`))
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
});

test("hire amounts are kept for hired vehicles only", async () => {
  const hired = await newVehicle({ ownership: "HIRED", ownerName: "Ali" });
  const amounts = { hireAmount: 20000, advancePaid: 5000 };

  const trip = await newTrip({ vehicleId: hired.id, ...amounts });
  assert.equal(Number(trip.hireAmount), 20000);

  const own = await newTrip(amounts);
  assert.equal(own.hireAmount, null);

  const tooMuch = await post("/trips", {
    vehicleId: hired.id,
    driverId: trip.driverId,
    fromLocation: "A",
    toLocation: "B",
    hireAmount: 100,
    advancePaid: 200
  });
  assert.equal(tooMuch.status, 400);
});

test("after dispatch only the hire amounts and notes can change", async () => {
  const hired = await newVehicle({ ownership: "HIRED" });
  const trip = await newTrip({ vehicleId: hired.id, hireAmount: 1000 });
  await addToTrip(trip.id, (await newReceipt()).id);
  await post(`/trips/${trip.id}/dispatch`);

  const body = {
    vehicleId: hired.id,
    driverId: trip.driverId,
    fromLocation: "Pune",
    toLocation: "Delhi",
    hireAmount: 1000,
    advancePaid: 400
  };
  const path = `/trips/${trip.id}`;
  const costs = await api.call("PUT", path, owner.token, body);
  assert.equal(Number(costs.body.data.advancePaid), 400);

  const route = await api.call("PUT", path, owner.token, {
    ...body,
    toLocation: "Goa"
  });
  assert.equal(route.status, 409);
});

test("vehicle numbers are compared without spaces and case", async () => {
  const number = vehicleNo();
  await newVehicle({ vehicleNo: number });

  const again = await post("/vehicles", {
    vehicleNo: ` ${number.toLowerCase().slice(0, 4)}-${number.slice(4)} `,
    ownership: "OWN"
  });
  assert.equal(again.status, 409);
  // Another retailer may hire the same truck.
  await made("/vehicles", { vehicleNo: number, ownership: "HIRED" }, other.token);
});

test("retailers cannot see or use each other's records; the admin only looks", async () => {
  const trip = await newTrip();
  const customer = await newCustomer();
  const entry = await newReceipt();
  const invoice = await made("/invoices", invoiceBody(customer.id, [entry.id]));
  const foreignEntry = await newReceipt({}, other.token);

  for (const path of [`/trips/${trip.id}`, `/invoices/${invoice.id}`]) {
    assert.equal((await api.call("GET", path, other.token)).status, 404);
    assert.equal((await api.call("GET", path, admin.token)).status, 200);
  }

  const denied = [
    await post(`/trips/${trip.id}/cancel`, {}, other.token),
    await post(`/invoices/${invoice.id}/cancel`, { reason: "x" }, other.token),
    await post(
      `/invoices/${invoice.id}/payments`,
      { amount: 1, method: "CASH", paidOn: today() },
      other.token
    )
  ];
  assert.deepEqual(denied.map((r) => r.status), [404, 404, 404]);

  assert.equal((await addToTrip(trip.id, foreignEntry.id)).status, 409);
  assert.equal(
    (await post("/invoices", invoiceBody(customer.id, [foreignEntry.id])))
      .status,
    400
  );
  assert.equal(
    (
      await post(
        "/trips",
        {
          vehicleId: trip.vehicleId,
          driverId: trip.driverId,
          fromLocation: "A",
          toLocation: "B"
        },
        other.token
      )
    ).status,
    400
  );

  for (const path of ["/vehicles", "/drivers", "/customers", "/trips"]) {
    const list = await api.call("GET", path, other.token);
    assert.ok(
      list.body.data.items.every((item: any) => item.retailerId === other.id),
      path
    );
    assert.equal((await post(path, {}, admin.token)).status, 403, path);
  }
  assert.equal((await post("/invoices", {}, admin.token)).status, 403);
});

test("GST is split within a state and whole between states", async () => {
  const customer = await newCustomer({ gstNo: "27abcde1234f1z5" });
  assert.equal(customer.gstNo, "27ABCDE1234F1Z5");

  const entries = [
    await newReceipt({ items: [{ productId, weightKg: 100.05 }] }),
    await newReceipt()
  ];
  const local = await made(
    "/invoices",
    invoiceBody(customer.id, [entries[0].id, entries[1].id])
  );
  // 1000.50 + 1000.00 = 2000.50; 2.5 % is 50.0125.
  assert.deepEqual(
    [local.subtotal, local.cgst, local.sgst, local.igst, local.total].map(
      Number
    ),
    [2000.5, 50.01, 50.01, 0, 2100.52]
  );
  assert.equal(local.items.length, 2);

  const interstate = await made(
    "/invoices",
    invoiceBody(customer.id, [(await newReceipt()).id], {
      taxType: "IGST",
      gstRate: 12
    })
  );
  assert.deepEqual(
    [interstate.cgst, interstate.igst, interstate.total].map(Number),
    [0, 120, 1120]
  );
});

test("a receipt is billed once and frozen while it is billed", async () => {
  const customer = await newCustomer();
  const entry = await newReceipt();
  const results = await Promise.all([
    post("/invoices", invoiceBody(customer.id, [entry.id])),
    post("/invoices", invoiceBody(customer.id, [entry.id]))
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const invoice = results.find((r) => r.status === 201)!.body.data;

  const edit = () =>
    api.call("PUT", `/entries/${entry.id}`, owner.token, {
      consignorName: "Changed"
    });
  assert.equal((await edit()).status, 409);
  assert.equal(
    (await post(`/entries/${entry.id}/void`, { reason: "x" })).status,
    409
  );

  const cancelled = await post(`/invoices/${invoice.id}/cancel`, {
    reason: "Wrong rate"
  });
  assert.equal(cancelled.body.data.status, "CANCELLED");
  assert.equal(cancelled.body.data.items.length, 1, "still printable");
  assert.equal((await edit()).status, 200);
  await made("/invoices", invoiceBody(customer.id, [entry.id]));
});

test("a receipt needs a payer, and a void one cannot be billed", async () => {
  const customer = await newCustomer();
  const noPayer = await newReceipt({ paymentType: undefined });
  const voided = await newReceipt();
  await post(`/entries/${voided.id}/void`, { reason: "x" });

  assert.equal(
    (await post("/invoices", invoiceBody(customer.id, [noPayer.id]))).status,
    400
  );
  assert.equal(
    (await post("/invoices", invoiceBody(customer.id, [voided.id]))).status,
    409
  );
});

test("invoice numbers are consecutive, also when some fail or run in parallel", async () => {
  const customer = await newCustomer();
  const good = await Promise.all(Array.from({ length: 6 }, () => newReceipt()));
  const noPayer = await newReceipt({ paymentType: undefined });
  const results = await Promise.all([
    ...good.map((entry) =>
      post("/invoices", invoiceBody(customer.id, [entry.id]))
    ),
    post("/invoices", invoiceBody(customer.id, [noPayer.id]))
  ]);
  const numbers = results
    .filter((r) => r.status === 201)
    .map((r) => r.body.data.invoiceNo as string)
    .sort();

  assert.equal(numbers.length, 6);
  assert.match(numbers[0], /^INV\/\d\d-\d\d\/\d{5}$/);
  const serial = (number: string) => Number(number.slice(-5));
  assert.equal(serial(numbers[5]) - serial(numbers[0]), 5);
});

test("payments reduce the balance, never below zero, and can be reversed", async () => {
  const customer = await newCustomer();
  const invoice = await made(
    "/invoices",
    invoiceBody(customer.id, [(await newReceipt()).id], { gstRate: 0 })
  );
  const pay = (amount: number, paidOn = today()) =>
    post(`/invoices/${invoice.id}/payments`, {
      amount,
      method: "UPI",
      reference: "REF1",
      paidOn
    });
  const outstanding = async () =>
    (
      await api.call(
        "GET",
        `/customers?search=${customer.name}`,
        owner.token
      )
    ).body.data.items[0].outstanding;

  assert.equal((await pay(1000.01)).status, 400);
  assert.equal((await pay(100, "2999-01-01")).status, 400);

  const both = await Promise.all([pay(700), pay(700)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 400]);
  assert.equal(await outstanding(), "300.00");

  assert.equal(
    (await post(`/invoices/${invoice.id}/cancel`, { reason: "x" })).status,
    409
  );

  const payment = both.find((r) => r.status === 201)!.body.data.payments[0];
  const reverse = () =>
    post(`/invoices/${invoice.id}/payments/${payment.id}/reverse`, {
      reason: "Bounced"
    });
  assert.equal((await reverse()).status, 200);
  assert.equal((await reverse()).status, 409);
  assert.equal(await outstanding(), "1000.00");
  assert.equal((await pay(1000)).status, 201);
  assert.equal(await outstanding(), "0.00");
});

test("lists offer only receipts that can still be used", async () => {
  const name = unique("Payer ");
  const paid = await newReceipt({ consignorName: name });
  const toPay = await newReceipt({
    consigneeName: name.toUpperCase(),
    paymentType: "TO_PAY"
  });
  await newReceipt({ consigneeName: name });
  const customer = await newCustomer({ name });

  const ids = async (query: string) =>
    (await api.call("GET", `/entries?${query}`, owner.token)).body.data.receipts
      .map((r: any) => r.id)
      .sort((a: number, b: number) => a - b);
  const payer = `uninvoiced=true&payer=${encodeURIComponent(name)}`;

  assert.deepEqual(await ids(payer), [paid.id, toPay.id]);
  await made("/invoices", invoiceBody(customer.id, [paid.id]));
  assert.deepEqual(await ids(payer), [toPay.id]);

  const trip = await newTrip();
  await addToTrip(trip.id, paid.id);
  assert.ok(!(await ids("unassigned=true&limit=100")).includes(paid.id));
});

test("the financial year starts in April and follows Indian time", async () => {
  const { financialYear, todayInIndia } = await import(
    "../src/utils/india-date"
  );

  assert.equal(financialYear(new Date("2027-03-31")), "26-27");
  assert.equal(financialYear(new Date("2027-04-01")), "27-28");
  assert.equal(financialYear(new Date("2099-12-01")), "99-00");
  assert.equal(
    financialYear(todayInIndia(new Date("2027-03-31T19:00:00Z"))),
    "27-28"
  );
});
