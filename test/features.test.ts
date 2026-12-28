import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { PASSWORD, startApi, unique } from "./helpers";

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

  const { body } = await api.call("POST", "/products", admin.token, {
    name: unique("Product "),
    ratePerKg: 10
  });
  productId = body.data.id;
});

after(() => api.stop());

const newReceipt = async (overrides: object = {}) => {
  const { status, body } = await api.call("POST", "/entries", owner.token, {
    consignorName: "Sender",
    consigneeName: "Receiver",
    fromLocation: "Pune",
    toLocation: "Delhi",
    truckNo: "MH12AB1234",
    items: [{ productId, weightKg: 100 }],
    ...overrides
  });
  assert.equal(status, 201, body.message);
  return body.data;
};

test("the admin sees every receipt, a retailer only their own", async () => {
  const receipt = await newReceipt();
  const path = `/entries/receipt/${receipt.receiptNumber}`;
  const list = `/entries?search=${receipt.receiptNumber}`;
  const total = async (token: string) =>
    (await api.call("GET", list, token)).body.data.pagination.total;

  assert.equal((await api.call("GET", path, admin.token)).status, 200);
  assert.equal((await api.call("GET", path, owner.token)).status, 200);
  assert.equal((await api.call("GET", path, other.token)).status, 404);
  assert.deepEqual(
    [await total(admin.token), await total(owner.token), await total(other.token)],
    [1, 1, 0]
  );
});

test("the admin cannot issue or edit receipts", async () => {
  const receipt = await newReceipt();
  const create = await api.call("POST", "/entries", admin.token, {});
  const edit = await api.call("PUT", `/entries/${receipt.id}`, admin.token, {
    consignorName: "Changed"
  });

  assert.deepEqual([create.status, edit.status], [403, 403]);
});

test("search ignores case and matches names and trucks; status filters", async () => {
  const name = unique("Findme");
  const receipt = await newReceipt({ consigneeName: name });
  const find = async (query: string) =>
    (await api.call("GET", `/entries?${query}`, owner.token)).body.data
      .receipts.map((r: any) => r.id);

  assert.deepEqual(await find(`search=${name.toUpperCase()}`), [receipt.id]);
  assert.deepEqual(await find(`search=${name}&status=VOID`), []);
  assert.equal(
    (await api.call("GET", "/entries?status=WRONG", owner.token)).status,
    400
  );
});

test("a receipt can be voided once, with a reason, by its owner", async () => {
  const receipt = await newReceipt();
  const path = `/entries/${receipt.id}/void`;

  assert.equal((await api.call("POST", path, owner.token, {})).status, 400);
  assert.equal(
    (await api.call("POST", path, other.token, { reason: "x" })).status,
    404
  );

  const results = await Promise.all([
    api.call("POST", path, owner.token, { reason: "Wrong party" }),
    api.call("POST", path, owner.token, { reason: "Wrong party" })
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);

  const saved = await api.prisma.entry.findUniqueOrThrow({
    where: { id: receipt.id }
  });
  assert.equal(saved.status, "VOID");
  assert.equal(saved.voidReason, "Wrong party");
  assert.equal(saved.voidedById, owner.id);
  assert.ok(saved.voidedAt);
  assert.equal(Number(saved.totalAmount), 1000);
});

test("a void receipt and its challan are frozen", async () => {
  const receipt = await newReceipt();
  await api.call("POST", `/entries/${receipt.id}/void`, admin.token, {
    reason: "Cancelled"
  });

  const edit = await api.call("PUT", `/entries/${receipt.id}`, owner.token, {
    consignorName: "Changed"
  });
  const challan = await api.call(
    "PUT",
    `/challans/${receipt.challanId}`,
    owner.token,
    { driverName: "Changed" }
  );
  assert.deepEqual([edit.status, challan.status], [409, 409]);
});

test("the challan follows the receipt, but keeps separate changes", async () => {
  const receipt = await newReceipt();
  assert.equal(receipt.challan.items.length, 1);

  await api.call("PUT", `/challans/${receipt.challanId}`, owner.token, {
    driverName: "Ravi",
    truckNo: "OTHER-TRUCK"
  });
  const { body } = await api.call(
    "PUT",
    `/entries/${receipt.id}`,
    owner.token,
    {
      truckNo: "NEW-TRUCK",
      toLocation: "Jaipur",
      items: [{ productId, weightKg: 250 }]
    }
  );

  assert.equal(body.data.truckNo, "NEW-TRUCK");
  assert.equal(body.data.challan.truckNo, "OTHER-TRUCK");
  assert.equal(body.data.challan.driverName, "Ravi");
  assert.equal(body.data.challan.toLocation, "Jaipur");
  assert.equal(Number(body.data.challan.items[0].weightKg), 250);
});

test("a challan can be created for a receipt that has none", async () => {
  const receipt = await newReceipt();
  await api.prisma.challan.delete({ where: { id: receipt.challanId } });

  const body = {
    entryId: receipt.id,
    truckNo: "T1",
    driverName: "Ravi",
    fromLocation: "Pune",
    toLocation: "Delhi"
  };
  const created = await api.call("POST", "/challans", owner.token, body);
  assert.equal(created.status, 201, created.body.message);
  assert.equal(created.body.data.entry.id, receipt.id);
  assert.equal(created.body.data.items.length, 1);

  const again = await api.call("POST", "/challans", owner.token, body);
  assert.equal(again.status, 409);
});

test("a challan without a receipt cannot be changed by a retailer", async () => {
  const orphan = await api.prisma.challan.create({ data: { truckNo: "T1" } });
  const { status } = await api.call(
    "PUT",
    `/challans/${orphan.id}`,
    owner.token,
    { truckNo: "T2" }
  );
  assert.equal(status, 403);
});

test("parallel price changes leave one active rate", async () => {
  await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      api.call("POST", "/rates", admin.token, { productId, ratePerKg: 10 + i })
    )
  );
  const active = await api.prisma.rate.count({
    where: { productId, isActive: true }
  });
  assert.equal(active, 1);
});

test("products can be created in parallel", async () => {
  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      api.call("POST", "/products", admin.token, {
        name: unique("Parallel "),
        ratePerKg: 1
      })
    )
  );
  assert.ok(results.every((r) => r.status === 201));
});

test("switching a user off ends the session at once", async () => {
  const user = await api.createUser("RETAILER");
  await api.call("PATCH", `/users/${user.id}/status`, admin.token, {
    isActive: false
  });

  assert.equal((await api.call("GET", "/entries", user.token)).status, 401);
  // Only someone with the right password learns that the account is off.
  assert.match(
    (await api.login(user.username, "wrong")).body.message,
    /Invalid username or password/
  );
  assert.match((await api.login(user.username)).body.message, /disabled/);
});

test("an admin cannot deactivate their own account", async () => {
  const { status } = await api.call(
    "PATCH",
    `/users/${admin.id}/status`,
    admin.token,
    { isActive: false }
  );
  assert.equal(status, 400);
});

test("a user can change their own password", async () => {
  const user = await api.createUser("RETAILER");
  const change = (currentPassword: string, newPassword: string) =>
    api.call("POST", "/auth/change-password", user.token, {
      currentPassword,
      newPassword
    });

  assert.equal((await change("wrong", "Another-pass-1")).status, 400);
  assert.equal((await change(PASSWORD, "short")).status, 400);
  assert.equal((await change(PASSWORD, PASSWORD)).status, 400);
  assert.equal((await change(PASSWORD, "Another-pass-1")).status, 200);
  assert.equal((await api.login(user.username, PASSWORD)).status, 401);
  assert.equal((await api.login(user.username, "Another-pass-1")).status, 200);
});

test("repeated failed logins are blocked for that account only", async () => {
  const user = await api.createUser("RETAILER");
  const statuses: number[] = [];

  for (let i = 0; i < 11; i++) {
    statuses.push((await api.login(user.username, "wrong")).status);
  }

  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401));
  assert.equal(statuses[10], 429);
  assert.equal((await api.login(owner.username)).status, 200);
});

test("bad input gets a 4xx answer, not a server error", async () => {
  const receipt = (items: object[]) =>
    api.call("POST", "/entries", owner.token, {
      consignorName: "A",
      consigneeName: "B",
      fromLocation: "C",
      toLocation: "D",
      truckNo: "E",
      items
    });

  const cases = {
    brokenJson: await api.call("POST", "/entries", owner.token, "{oops"),
    hugeId: await api.call("GET", "/products/99999999999", owner.token),
    unknownProduct: await receipt([{ productId: 2147483647, weightKg: 1 }]),
    duplicate: await receipt([
      { productId, weightKg: 1 },
      { productId, weightKg: 2 }
    ]),
    tinyWeight: await receipt([{ productId, weightKg: 0.0004 }]),
    unknownRateProduct: await api.call("POST", "/rates", admin.token, {
      productId: 2147483647,
      ratePerKg: 1
    })
  };

  for (const [name, { status, body }] of Object.entries(cases)) {
    assert.ok(status >= 400 && status < 500, `${name}: ${status}`);
    assert.ok(body.message, name);
  }
});

test("a total too large for the database is refused", async () => {
  const { body } = await api.call("POST", "/products", admin.token, {
    name: unique("Expensive "),
    ratePerKg: 999999999
  });
  const { status } = await api.call("POST", "/entries", owner.token, {
    consignorName: "A",
    consigneeName: "B",
    fromLocation: "C",
    toLocation: "D",
    truckNo: "E",
    items: [{ productId: body.data.id, weightKg: 999999 }]
  });
  assert.equal(status, 400);
});

test("the total equals the sum of the printed line amounts", async () => {
  const second = await api.call("POST", "/products", admin.token, {
    name: unique("Second "),
    ratePerKg: 3.33
  });
  const receipt = await newReceipt({
    items: [
      { productId, weightKg: 0.333 },
      { productId: second.body.data.id, weightKg: 1.235 }
    ]
  });
  const sum = receipt.items.reduce(
    (total: number, item: any) => total + Math.round(item.totalAmount * 100),
    0
  );
  assert.equal(Math.round(receipt.totalAmount * 100), sum);
});
