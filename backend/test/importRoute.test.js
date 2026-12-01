const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { loadRoute, callHandler } = require("../test-helpers/loadRoute");
const { createFakeDb } = require("../test-helpers/fakeInventoryDb");

let state, route;

beforeEach(() => {
  const fake = createFakeDb({
    products: [{ id: 1, name: "Existing", quantity: 4 }],
    suppliers: [{ id: 7, name: "Acme" }],
  });
  state = fake.state;
  route = loadRoute("imports.js", fake.db)["POST /products"];
});

const rows = [
  { name: "Mouse", price: 799, quantity: 25, supplier: "acme" },
  { name: "Cable", price: 50, quantity: 0 },
  { name: "Existing", price: 5 },
  { name: "", price: 5 },
];

describe("POST /import/products", () => {
  test("dry run previews the result and saves nothing", async () => {
    const r = await callHandler(route, { body: { rows, dry_run: true } });
    assert.equal(r.code, 200);
    assert.deepEqual(r.body.summary, { total: 4, toImport: 2, skipped: 1, errors: 1 });
    assert.equal(state.products.size, 1);
    assert.equal(state.ledger.length, 0);
  });

  test("the preview never exposes internal row data", async () => {
    const r = await callHandler(route, { body: { rows, dry_run: true } });
    assert.ok(r.body.results.every((x) => !("data" in x)));
  });

  test("a real import saves valid rows and writes OPENING ledger rows only for stocked products", async () => {
    const r = await callHandler(route, { body: { rows, dry_run: false } });
    assert.equal(r.code, 201);
    assert.equal(r.body.imported, 2);
    assert.equal(state.products.size, 3);
    assert.equal(state.ledger.length, 1);
    assert.equal(state.ledger[0].type, "OPENING");
    assert.equal(state.ledger[0].after, 25);
    assert.equal(state.ledger[0].reason, "Imported from file");
    assert.equal(state.ledger[0].user_id, 5);
    assert.equal(state.tx, "committed");
  });

  test("a database failure part-way rolls everything back", async () => {
    state.failOnProductInsert = 2;
    const r = await callHandler(route, {
      body: {
        rows: [
          { name: "A", price: 1, quantity: 3 },
          { name: "B", price: 2, quantity: 4 },
        ],
        dry_run: false,
      },
    });
    assert.equal(r.code, 500);
    assert.equal(state.products.size, 1, "no product from the failed import may remain");
    assert.equal(state.ledger.length, 0);
    assert.equal(state.tx, "rolled back");
  });

  test("returns 400 and saves nothing when every row is invalid", async () => {
    const r = await callHandler(route, { body: { rows: [{ name: "", price: 1 }], dry_run: false } });
    assert.equal(r.code, 400);
    assert.equal(state.products.size, 1);
  });

  test("returns 400 for missing, empty or oversized input", async () => {
    assert.equal((await callHandler(route, { body: { dry_run: true } })).code, 400);
    assert.equal((await callHandler(route, { body: { rows: [], dry_run: true } })).code, 400);
    const tooMany = new Array(1001).fill({ name: "x", price: 1 });
    assert.equal((await callHandler(route, { body: { rows: tooMany, dry_run: true } })).code, 400);
  });

  test("accepts exactly 1000 rows", async () => {
    const thousand = Array.from({ length: 1000 }, (_, i) => ({ name: "P" + i, price: 1 }));
    const r = await callHandler(route, { body: { rows: thousand, dry_run: true } });
    assert.equal(r.code, 200);
    assert.equal(r.body.summary.toImport, 1000);
  });
});
