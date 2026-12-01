const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { loadRoute, callHandler } = require("../test-helpers/loadRoute");
const { createFakeDb } = require("../test-helpers/fakeInventoryDb");

let state, sales, purchases, products;

beforeEach(() => {
  const fake = createFakeDb({
    products: [
      { id: 1, name: "Headphones", quantity: 10, supplier_id: 7 },
      { id: 2, name: "Pen", quantity: 0, supplier_id: null },
    ],
  });
  state = fake.state;
  sales = loadRoute("sales.js", fake.db);
  purchases = loadRoute("purchases.js", fake.db);
  products = loadRoute("products.js", fake.db);
});

const lastLedgerRow = () => state.ledger[state.ledger.length - 1];

describe("POST /sales", () => {
  test("reduces stock and writes a SALE ledger row with before/after and the user", async () => {
    const r = await callHandler(sales["POST /"], { body: { product_id: 1, quantity: "3" } });
    assert.equal(r.code, 201);
    assert.equal(state.products.get(1).quantity, 7);
    assert.deepEqual(lastLedgerRow(), {
      product_id: 1,
      type: "SALE",
      change: -3,
      before: 10,
      after: 7,
      reason: null,
      reference_id: 1,
      user_id: 5,
    });
    assert.equal(state.tx, "committed");
  });

  test("refuses to oversell and changes nothing", async () => {
    const r = await callHandler(sales["POST /"], { body: { product_id: 1, quantity: 50 } });
    assert.equal(r.code, 400);
    assert.equal(state.products.get(1).quantity, 10);
    assert.equal(state.ledger.length, 0);
    assert.equal(state.sales.length, 0);
    assert.equal(state.tx, "rolled back");
  });

  test("can sell exactly the remaining stock", async () => {
    const r = await callHandler(sales["POST /"], { body: { product_id: 1, quantity: 10 } });
    assert.equal(r.code, 201);
    assert.equal(state.products.get(1).quantity, 0);
  });

  for (const bad of [0, -2, 1.5, "abc", ""]) {
    test(`rejects invalid quantity ${JSON.stringify(bad)}`, async () => {
      const r = await callHandler(sales["POST /"], { body: { product_id: 1, quantity: bad } });
      assert.equal(r.code, 400);
      assert.equal(state.ledger.length, 0);
    });
  }

  test("returns 404 for an unknown product", async () => {
    const r = await callHandler(sales["POST /"], { body: { product_id: 999, quantity: 1 } });
    assert.equal(r.code, 404);
  });
});

describe("POST /purchases", () => {
  test("increases stock, uses the product's supplier and writes a PURCHASE ledger row", async () => {
    const r = await callHandler(purchases["POST /"], { body: { product_id: 1, quantity: 5 } });
    assert.equal(r.code, 201);
    assert.equal(state.products.get(1).quantity, 15);
    assert.equal(state.purchases[0].supplier_id, 7);
    const row = lastLedgerRow();
    assert.equal(row.type, "PURCHASE");
    assert.equal(row.change, 5);
    assert.equal(row.before, 10);
    assert.equal(row.after, 15);
  });

  test("rejects a non-positive quantity", async () => {
    const r = await callHandler(purchases["POST /"], { body: { product_id: 1, quantity: 0 } });
    assert.equal(r.code, 400);
  });
});

describe("POST /products/:id/adjust", () => {
  test("corrects stock and records an ADJUSTMENT with the reason", async () => {
    const r = await callHandler(products["POST /:id/adjust"], {
      params: { id: 1 },
      body: { new_quantity: 8, reason: "physical count" },
    });
    assert.equal(r.code, 200);
    assert.equal(state.products.get(1).quantity, 8);
    const row = lastLedgerRow();
    assert.equal(row.type, "ADJUSTMENT");
    assert.equal(row.change, -2);
    assert.equal(row.reason, "physical count");
  });

  test("requires a reason", async () => {
    const r = await callHandler(products["POST /:id/adjust"], { params: { id: 1 }, body: { new_quantity: 8, reason: "  " } });
    assert.equal(r.code, 400);
    assert.equal(state.products.get(1).quantity, 10);
  });

  test("rejects a negative quantity and an unchanged quantity", async () => {
    const neg = await callHandler(products["POST /:id/adjust"], { params: { id: 1 }, body: { new_quantity: -1, reason: "x" } });
    const same = await callHandler(products["POST /:id/adjust"], { params: { id: 1 }, body: { new_quantity: 10, reason: "x" } });
    assert.equal(neg.code, 400);
    assert.equal(same.code, 400);
    assert.equal(state.ledger.length, 0);
  });

  test("returns 404 for an unknown product", async () => {
    const r = await callHandler(products["POST /:id/adjust"], { params: { id: 404 }, body: { new_quantity: 1, reason: "x" } });
    assert.equal(r.code, 404);
  });
});

describe("POST /products", () => {
  test("creates a product with an OPENING ledger row when it starts with stock", async () => {
    const r = await callHandler(products["POST /"], { body: { name: "Notebook", category: "Stationery", price: "20", quantity: "15" } });
    assert.equal(r.code, 201);
    const row = lastLedgerRow();
    assert.equal(row.type, "OPENING");
    assert.equal(row.before, 0);
    assert.equal(row.after, 15);
  });

  test("writes no ledger row when it starts with zero stock", async () => {
    const r = await callHandler(products["POST /"], { body: { name: "Notebook", price: "20" } });
    assert.equal(r.code, 201);
    assert.equal(state.ledger.length, 0);
  });

  test("rejects a blank name and a negative price", async () => {
    const blank = await callHandler(products["POST /"], { body: { name: "  ", price: "10" } });
    const neg = await callHandler(products["POST /"], { body: { name: "A", price: "-5" } });
    assert.equal(blank.code, 400);
    assert.equal(neg.code, 400);
  });
});

describe("ledger integrity", () => {
  test("the sum of all ledger changes equals the change in stock", async () => {
    await callHandler(sales["POST /"], { body: { product_id: 1, quantity: 3 } });
    await callHandler(purchases["POST /"], { body: { product_id: 1, quantity: 8 } });
    await callHandler(products["POST /:id/adjust"], { params: { id: 1 }, body: { new_quantity: 12, reason: "count" } });
    const total = state.ledger.filter((l) => l.product_id === 1).reduce((sum, l) => sum + l.change, 0);
    assert.equal(10 + total, state.products.get(1).quantity);
    assert.equal(state.products.get(1).quantity, 12);
  });
});
