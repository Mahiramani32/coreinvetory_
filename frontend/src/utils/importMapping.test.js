import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mapHeaders, normalizeRows, cleanNumber } from "./importMapping.js";

describe("mapHeaders", () => {
  test("matches the headings of the downloadable template", () => {
    const m = mapHeaders(["Name", "Price", "Quantity", "Minimum Stock", "Supplier", "Category"]);
    assert.equal(m.missingRequired.length, 0);
    assert.equal(Object.keys(m.mapping).length, 6);
  });

  test("matches natural names in any order", () => {
    const m = mapHeaders(["S.No", "Product Name", "QTY", "Rate (INR)", "Vendor", "Re-order Level", "Type", "Notes"]);
    assert.equal(m.mapping.name, "Product Name");
    assert.equal(m.mapping.quantity, "QTY");
    assert.equal(m.mapping.price, "Rate (INR)");
    assert.equal(m.mapping.supplier, "Vendor");
    assert.equal(m.mapping.minimum_stock, "Re-order Level");
    assert.equal(m.mapping.category, "Type");
    assert.deepEqual(m.unmapped, ["S.No", "Notes"]);
    assert.equal(m.missingRequired.length, 0);
  });

  test("ignores units in brackets", () => {
    const m = mapHeaders(["Name", "Price (Rs)", "Quantity (pcs)"]);
    assert.equal(m.mapping.price, "Price (Rs)");
    assert.equal(m.mapping.quantity, "Quantity (pcs)");
  });

  test("does not confuse 'Stock' with 'Minimum Stock'", () => {
    const m = mapHeaders(["Stock", "Minimum Stock", "Name", "Price"]);
    assert.equal(m.mapping.quantity, "Stock");
    assert.equal(m.mapping.minimum_stock, "Minimum Stock");
  });

  test("uses each heading only once", () => {
    const m = mapHeaders(["product", "Product Name", "price"]);
    assert.equal(m.mapping.name, "Product Name");
  });

  test("reports missing required columns", () => {
    assert.deepEqual(mapHeaders(["Foo", "Bar"]).missingRequired, ["name", "price"]);
  });
});

describe("cleanNumber", () => {
  const cases = [
    ["₹1,200.50", 1200.5],
    ["Rs. 1200", 1200],
    ["INR 99", 99],
    [" 25 ", 25],
    [7, 7],
  ];
  for (const [input, expected] of cases) {
    test(`${JSON.stringify(input)} becomes ${expected}`, () => {
      assert.equal(cleanNumber(input), expected);
    });
  }

  test("blank values stay blank so the server can apply defaults", () => {
    assert.equal(cleanNumber(""), "");
    assert.equal(cleanNumber(null), "");
    assert.equal(cleanNumber(undefined), "");
  });

  test("text that is not a number is passed through for the server to reject", () => {
    assert.equal(cleanNumber("abc"), "abc");
    assert.equal(cleanNumber("12abc"), "12abc");
  });
});

describe("normalizeRows", () => {
  const raw = [
    { "Product Name": "  Pen ", Rate: 10, Qty: "5", Vendor: "Acme" },
    { "Product Name": "", Rate: "", Qty: "", Vendor: "" },
    { "Product Name": "Book", Rate: "₹1,200", Qty: "", Vendor: "" },
  ];

  test("skips blank rows and counts them", () => {
    const out = normalizeRows(raw);
    assert.equal(out.rows.length, 2);
    assert.equal(out.skippedBlank, 1);
  });

  test("keeps the real spreadsheet row numbers", () => {
    const out = normalizeRows(raw);
    assert.deepEqual(out.rows.map((r) => r._row), [2, 4]);
  });

  test("trims names and cleans currency", () => {
    const out = normalizeRows(raw);
    assert.equal(out.rows[0].name, "Pen");
    assert.equal(out.rows[1].price, 1200);
    assert.equal(out.rows[1].quantity, "");
  });

  test("reports when there is no name or price column", () => {
    assert.deepEqual(normalizeRows([{ Foo: 1, Bar: 2 }]).missingRequired, ["name", "price"]);
  });
});
