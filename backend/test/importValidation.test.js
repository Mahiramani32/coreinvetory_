const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { validateProductRows, summarize, MAX_ROWS } = require("../utils/importValidation");

const ctx = () => ({
  existingNames: new Set(["old item"]),
  supplierByName: new Map([["acme", 7]]),
});

const one = (row) => validateProductRows([row], ctx())[0];

describe("validateProductRows", () => {
  test("accepts a complete row and matches the supplier ignoring case", () => {
    const r = one({ name: "Mouse", category: "Electronics", price: 799, quantity: 25, minimum_stock: 3, supplier: "ACME" });
    assert.equal(r.status, "ok");
    assert.deepEqual(r.data, {
      name: "Mouse",
      category: "Electronics",
      price: 799,
      quantity: 25,
      minimum_stock: 3,
      supplier_id: 7,
    });
  });

  test("fills defaults: quantity 0, minimum stock 5, no category, no supplier", () => {
    const r = one({ name: "Cable", price: "50" });
    assert.equal(r.status, "ok");
    assert.deepEqual(r.data, { name: "Cable", category: null, price: 50, quantity: 0, minimum_stock: 5, supplier_id: null });
  });

  test("keeps an explicit minimum stock of 0", () => {
    assert.equal(one({ name: "X", price: 1, minimum_stock: 0 }).data.minimum_stock, 0);
  });

  const badRows = [
    ["blank name", { name: "", price: 10 }, "Name is required"],
    ["missing price", { name: "A", price: "" }, "Price is required"],
    ["negative price", { name: "A", price: -1 }, "Price must be"],
    ["non-numeric price", { name: "A", price: "abc" }, "Price must be"],
    ["absurdly large price", { name: "A", price: 1e12 }, "too large"],
    ["fractional quantity", { name: "A", price: 5, quantity: 1.5 }, "Quantity must be"],
    ["negative quantity", { name: "A", price: 5, quantity: -2 }, "Quantity must be"],
    ["bad minimum stock", { name: "A", price: 5, minimum_stock: "x" }, "Minimum stock must be"],
    ["name over 150 characters", { name: "n".repeat(151), price: 5 }, "150"],
  ];
  for (const [label, row, expected] of badRows) {
    test(`rejects ${label}`, () => {
      const r = one(row);
      assert.equal(r.status, "error");
      assert.match(r.messages.join(" "), new RegExp(expected));
      assert.equal(r.data, null);
    });
  }

  test("skips a product that already exists, ignoring case", () => {
    assert.equal(one({ name: "OLD ITEM", price: 5 }).status, "skip");
  });

  test("skips a duplicate inside the file and names the first row", () => {
    const [first, second] = validateProductRows(
      [
        { name: "Mouse", price: 1 },
        { name: "mouse", price: 2 },
      ],
      ctx()
    );
    assert.equal(first.status, "ok");
    assert.equal(second.status, "skip");
    assert.match(second.messages[0], /row 2/);
  });

  test("imports with a warning when the supplier is unknown", () => {
    const r = one({ name: "Lamp", price: 5, supplier: "Nobody" });
    assert.equal(r.status, "ok");
    assert.equal(r.data.supplier_id, null);
    assert.equal(r.warnings.length, 1);
  });

  test("reports spreadsheet row numbers: index + 2, or the supplied _row", () => {
    const rows = validateProductRows([{ name: "A", price: 1 }, { name: "B", price: 1, _row: 12 }], ctx());
    assert.equal(rows[0].row, 2);
    assert.equal(rows[1].row, 12);
  });
});

describe("summarize", () => {
  test("counts each outcome", () => {
    const results = validateProductRows(
      [
        { name: "A", price: 1 },
        { name: "OLD ITEM", price: 1 },
        { name: "", price: 1 },
      ],
      ctx()
    );
    assert.deepEqual(summarize(results), { total: 3, toImport: 1, skipped: 1, errors: 1 });
  });

  test("limit is 1000 rows", () => {
    assert.equal(MAX_ROWS, 1000);
  });
});
