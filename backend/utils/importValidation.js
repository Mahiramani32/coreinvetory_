// Validation for bulk product import. Pure functions (no database access) so they are easy to test.
// The browser also cleans the file, but this is the authoritative check: never trust the client.

const MAX_ROWS = 1000;

function isBlank(v) {
  return v === undefined || v === null || String(v).trim() === "";
}

function toNumber(v) {
  if (typeof v === "number") return v;
  return Number(String(v).trim());
}

/**
 * @param rows   array of { name, category, price, quantity, minimum_stock, supplier, _row? }
 * @param ctx    { existingNames: Set<lowercase product names>, supplierByName: Map<lowercase name, id> }
 * @returns      one result per input row:
 *   { row, name, status: "ok" | "error" | "skip", messages: [], warnings: [], data }
 *   data is only set when status is "ok"
 */
function validateProductRows(rows, ctx) {
  const { existingNames, supplierByName } = ctx;
  const firstSeenInFile = new Map(); // lowercase name -> sheet row number

  return rows.map((raw, i) => {
    const row = Number.isInteger(raw && raw._row) ? raw._row : i + 2; // row 1 of the sheet is the header
    const messages = [];
    const warnings = [];
    const src = raw || {};

    const name = isBlank(src.name) ? "" : String(src.name).trim();
    if (!name) messages.push("Name is required");
    else if (name.length > 150) messages.push("Name is longer than 150 characters");

    let price = null;
    if (isBlank(src.price)) {
      messages.push("Price is required");
    } else {
      price = toNumber(src.price);
      if (!Number.isFinite(price) || price < 0) messages.push("Price must be a number, 0 or more");
      else if (price > 99999999.99) messages.push("Price is too large");
      else price = Math.round(price * 100) / 100;
    }

    let quantity = 0;
    if (!isBlank(src.quantity)) {
      quantity = toNumber(src.quantity);
      if (!Number.isInteger(quantity) || quantity < 0) messages.push("Quantity must be a whole number, 0 or more");
    }

    let minimum_stock = 5; // same default as the Add Product form
    if (!isBlank(src.minimum_stock)) {
      minimum_stock = toNumber(src.minimum_stock);
      if (!Number.isInteger(minimum_stock) || minimum_stock < 0) {
        messages.push("Minimum stock must be a whole number, 0 or more");
      }
    }

    let category = isBlank(src.category) ? null : String(src.category).trim();
    if (category && category.length > 100) messages.push("Category is longer than 100 characters");

    let supplier_id = null;
    if (!isBlank(src.supplier)) {
      const key = String(src.supplier).trim().toLowerCase();
      if (supplierByName.has(key)) supplier_id = supplierByName.get(key);
      else warnings.push(`Supplier "${String(src.supplier).trim()}" not found, imported without a supplier`);
    }

    if (messages.length > 0) {
      return { row, name, status: "error", messages, warnings, data: null };
    }

    const key = name.toLowerCase();
    if (existingNames.has(key)) {
      return { row, name, status: "skip", messages: ["Already exists, skipped"], warnings, data: null };
    }
    if (firstSeenInFile.has(key)) {
      return {
        row,
        name,
        status: "skip",
        messages: [`Duplicate of row ${firstSeenInFile.get(key)} in this file, skipped`],
        warnings,
        data: null,
      };
    }
    firstSeenInFile.set(key, row);

    return {
      row,
      name,
      status: "ok",
      messages: [],
      warnings,
      data: { name, category, price, quantity, minimum_stock, supplier_id },
    };
  });
}

function summarize(results) {
  return {
    total: results.length,
    toImport: results.filter((r) => r.status === "ok").length,
    skipped: results.filter((r) => r.status === "skip").length,
    errors: results.filter((r) => r.status === "error").length,
  };
}

module.exports = { MAX_ROWS, validateProductRows, summarize };
