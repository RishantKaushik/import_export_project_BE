import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { PASSWORD, startApi, unique } from "./helpers";

let api: Awaited<ReturnType<typeof startApi>>;
type Account = Awaited<ReturnType<typeof api.createUser>>;
let admin: Account;
let retailer: Account;

before(async () => {
  api = await startApi();
  admin = await api.createUser("ADMIN");
  retailer = await api.createUser("RETAILER");
});

after(() => api.stop());

const newProduct = async (ratePerKg: number) => {
  const { status, body } = await api.call("POST", "/products", admin.token, {
    name: unique("Product "),
    ratePerKg
  });
  assert.equal(status, 201);
  return body.data.id as number;
};

const receiptBody = (productId: number, weightKg: number) => ({
  consignorName: "Sender",
  consigneeName: "Receiver",
  fromLocation: "Pune",
  toLocation: "Delhi",
  truckNo: "MH12AB1234",
  items: [{ productId, weightKg }]
});

const newReceipt = async (productId: number, weightKg: number) => {
  const { status, body } = await api.call(
    "POST",
    "/entries",
    retailer.token,
    receiptBody(productId, weightKg)
  );
  assert.equal(status, 201);
  return body.data;
};

test("SEC-01: a retailer can read products but not change them", async () => {
  const id = await newProduct(10);

  const create = await api.call("POST", "/products", retailer.token, {
    name: "Not allowed",
    ratePerKg: 1
  });
  const rename = await api.call("PUT", `/products/${id}`, retailer.token, {
    name: "Not allowed"
  });
  const disable = await api.call(
    "PATCH",
    `/products/${id}/status`,
    retailer.token,
    { isActive: false }
  );
  const read = await api.call("GET", `/products/${id}`, retailer.token);

  assert.deepEqual(
    [create.status, rename.status, disable.status, read.status],
    [403, 403, 403, 200]
  );
  assert.equal(read.body.data.isActive, true);
});

test("SEC-02: a password set by the admin replaces the old one", async () => {
  const user = await api.createUser("RETAILER");
  const update = await api.call("PUT", `/users/${user.id}`, admin.token, {
    password: "Another-pass-1"
  });

  assert.equal(update.status, 200);
  assert.equal(JSON.stringify(update.body).includes("passwordHash"), false);
  assert.equal((await api.login(user.username, PASSWORD)).status, 401);
  assert.equal((await api.login(user.username, "Another-pass-1")).status, 200);
});

test("SEC-02: editing without a password keeps the password", async () => {
  const user = await api.createUser("RETAILER");
  const update = await api.call("PUT", `/users/${user.id}`, admin.token, {
    name: "New name"
  });

  assert.equal(update.status, 200);
  assert.equal((await api.login(user.username)).status, 200);
});

test("UI-01: a retailer can be created and edited with blank fields", async () => {
  const blanks = {
    retailerGstNo: "",
    retailerEmail: "",
    retailerLogoUrl: "",
    retailerQuote: ""
  };
  const username = unique("blank");
  const create = await api.call("POST", "/users", admin.token, {
    name: "Blank fields",
    username,
    password: PASSWORD,
    ...blanks
  });
  assert.equal(create.status, 201);

  const path = `/users/${create.body.data.id}`;
  await api.call("PUT", path, admin.token, { retailerEmail: "a@example.com" });
  const clear = await api.call("PUT", path, admin.token, blanks);
  assert.equal(clear.status, 200);

  const saved = await api.call("GET", path, admin.token);
  assert.equal(saved.body.data.retailerEmail, null);

  const invalid = await api.call("PUT", path, admin.token, {
    retailerEmail: "not-an-email"
  });
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.message, /valid email/);
});

test("DATA-01: changing the weight updates the total weight and amount", async () => {
  const receipt = await newReceipt(await newProduct(10), 100);
  const { status, body } = await api.call(
    "PUT",
    `/entries/${receipt.id}`,
    retailer.token,
    { items: [{ productId: receipt.items[0].productId, weightKg: 500 }] }
  );

  assert.equal(status, 200);
  assert.equal(Number(body.data.totalWeight), 500);
  assert.equal(Number(body.data.totalAmount), 5000);
});

test("DATA-02: editing keeps the issued rate; a new product gets today's", async () => {
  const first = await newProduct(50);
  const second = await newProduct(7);
  const receipt = await newReceipt(first, 100);

  await api.call("POST", "/rates", admin.token, {
    productId: first,
    ratePerKg: 75
  });
  await api.call("POST", "/rates", admin.token, {
    productId: second,
    ratePerKg: 8
  });
  // Switching the product off must not block a correction either.
  await api.call("PATCH", `/products/${first}/status`, admin.token, {
    isActive: false
  });

  const typoFix = await api.call(
    "PUT",
    `/entries/${receipt.id}`,
    retailer.token,
    {
      consigneeName: "Receiver, corrected",
      items: [{ productId: first, weightKg: 100 }]
    }
  );
  assert.equal(typoFix.status, 200);
  assert.equal(Number(typoFix.body.data.totalAmount), 5000);

  const added = await api.call(
    "PUT",
    `/entries/${receipt.id}`,
    retailer.token,
    {
      items: [
        { productId: first, weightKg: 100 },
        { productId: second, weightKg: 10 }
      ]
    }
  );
  assert.equal(Number(added.body.data.totalAmount), 5080);
  assert.equal(Number(added.body.data.totalWeight), 110);
});

test("DATA-02: a new receipt uses today's rate", async () => {
  const productId = await newProduct(50);
  await api.call("POST", "/rates", admin.token, { productId, ratePerKg: 75 });

  assert.equal(
    Number((await newReceipt(productId, 100)).totalAmount),
    7500
  );
});

test("REL-01: receipts saved at the same moment all succeed", async () => {
  const productId = await newProduct(10);
  const receipts = await Promise.all(
    Array.from({ length: 40 }, () => newReceipt(productId, 1))
  );

  assert.equal(new Set(receipts.map((r) => r.receiptNumber)).size, 40);
});
