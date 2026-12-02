import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { filterAndSort, listCategories, categoryOf } from "./productFilters.js";

const products = [
  { id: 1, name: "Wireless Mouse", category: "Electronics", price: "799.00", quantity: 25, status: "Available", supplier_name: "Acme Traders" },
  { id: 2, name: "usb cable", category: "Electronics", price: "50.00", quantity: 3, status: "Low Stock", supplier_name: "Zed Supplies" },
  { id: 3, name: "Notebook", category: "Stationery", price: "120.50", quantity: 0, status: "Out of Stock", supplier_name: null },
  { id: 4, name: "Pen", category: null, price: "10.00", quantity: 100, status: "Available", supplier_name: "Acme Traders" },
  { id: 5, name: "Stapler", category: "  ", price: "9.99", quantity: 10, status: "Available", supplier_name: "" },
];
const ids = (rows) => rows.map((p) => p.id);

describe("search", () => {
  test("returns everything, in order, when nothing is set", () => {
    assert.deepEqual(ids(filterAndSort(products, {})), [1, 2, 3, 4, 5]);
  });
  test("matches names ignoring case", () => {
    assert.deepEqual(ids(filterAndSort(products, { search: "MOUSE" })), [1]);
  });
  test("matches category and supplier", () => {
    assert.deepEqual(ids(filterAndSort(products, { search: "station" })), [3]);
    assert.deepEqual(ids(filterAndSort(products, { search: "acme" })), [1, 4]);
  });
  test("trims spaces around the search text", () => {
    assert.deepEqual(ids(filterAndSort(products, { search: "  pen " })), [4]);
  });
  test("handles missing category and supplier without crashing", () => {
    assert.equal(filterAndSort(products, { search: "null" }).length, 0);
  });
});

describe("filters", () => {
  test("by category, treating blank categories as Uncategorized", () => {
    assert.equal(categoryOf(products[3]), "Uncategorized");
    assert.equal(categoryOf(products[4]), "Uncategorized");
    assert.deepEqual(ids(filterAndSort(products, { category: "Uncategorized" })), [4, 5]);
    assert.deepEqual(ids(filterAndSort(products, { category: "Electronics" })), [1, 2]);
  });
  test("restock shortcut shows low and out of stock, hides available", () => {
    assert.deepEqual(ids(filterAndSort(products, { status: "restock" })), [2, 3]);
  });
  test("by status", () => {
    assert.deepEqual(ids(filterAndSort(products, { status: "Low Stock" })), [2]);
  });
  test("combine with AND", () => {
    assert.deepEqual(ids(filterAndSort(products, { category: "Electronics", status: "Available" })), [1]);
    assert.deepEqual(ids(filterAndSort(products, { search: "acme", status: "Available", category: "Uncategorized" })), [4]);
  });
  test("lists unique categories alphabetically", () => {
    assert.deepEqual(listCategories(products), ["Electronics", "Stationery", "Uncategorized"]);
  });
});

describe("sorting", () => {
  test("by name ignoring case", () => {
    assert.deepEqual(ids(filterAndSort(products, { sortKey: "name" })), [3, 4, 5, 2, 1]);
    assert.deepEqual(ids(filterAndSort(products, { sortKey: "name", sortDir: "desc" })), [1, 2, 5, 4, 3]);
  });
  test("by price as a number, not as text", () => {
    assert.deepEqual(ids(filterAndSort(products, { sortKey: "price" })), [5, 4, 2, 3, 1]);
  });
  test("by quantity descending", () => {
    assert.deepEqual(ids(filterAndSort(products, { sortKey: "quantity", sortDir: "desc" })), [4, 1, 5, 2, 3]);
  });
  test("an unknown sort key keeps the original order", () => {
    assert.deepEqual(ids(filterAndSort(products, { sortKey: "bogus" })), [1, 2, 3, 4, 5]);
  });
  test("filtering and sorting work together", () => {
    assert.deepEqual(ids(filterAndSort(products, { category: "Electronics", sortKey: "price", sortDir: "desc" })), [1, 2]);
  });
  test("never changes the original array", () => {
    const before = JSON.stringify(products);
    filterAndSort(products, { sortKey: "price", sortDir: "desc" });
    assert.equal(JSON.stringify(products), before);
  });
  test("copes with an empty list", () => {
    assert.equal(filterAndSort([], { search: "x", sortKey: "name" }).length, 0);
  });
});
