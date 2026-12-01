// Turns a messy spreadsheet (any column order, different header names, "₹1,200", blank rows)
// into clean rows that match the product fields. Pure functions, no libraries, so they can be unit tested.

export const REQUIRED_FIELDS = ["name", "price"];

export const FIELD_LABELS = {
  name: "Name",
  category: "Category",
  price: "Price",
  quantity: "Quantity",
  minimum_stock: "Minimum stock",
  supplier: "Supplier",
};

// Header names (after lowercasing and removing spaces/symbols) that map to each field.
export const FIELD_ALIASES = {
  name: ["name", "productname", "product", "itemname", "item", "title"],
  category: ["category", "productcategory", "type", "group"],
  price: ["price", "unitprice", "rate", "mrp", "sellingprice", "cost", "amount"],
  quantity: ["quantity", "qty", "stock", "currentstock", "instock", "onhand", "units", "openingstock"],
  minimum_stock: [
    "minimumstock",
    "minstock",
    "minqty",
    "minimumquantity",
    "reorderlevel",
    "reorderpoint",
    "lowstock",
    "min",
  ],
  supplier: ["supplier", "suppliername", "vendor", "vendorname"],
};

export function normalizeHeader(h) {
  return String(h ?? "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, "") // drop units in brackets: "Price (INR)" -> "price"
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Match spreadsheet headers to product fields.
 * @returns { mapping: { field: originalHeader }, unmapped: [originalHeader], missingRequired: [field] }
 */
export function mapHeaders(headers) {
  const mapping = {};
  const used = new Set();
  const normalized = headers.map((h) => ({ original: h, key: normalizeHeader(h) }));

  for (const field of Object.keys(FIELD_ALIASES)) {
    const aliases = FIELD_ALIASES[field];
    // Prefer the alias listed first, so "Product Name" beats "Item" if both exist
    for (const alias of aliases) {
      const hit = normalized.find((h) => h.key === alias && !used.has(h.original));
      if (hit) {
        mapping[field] = hit.original;
        used.add(hit.original);
        break;
      }
    }
  }

  return {
    mapping,
    unmapped: headers.filter((h) => !used.has(h) && String(h).trim() !== ""),
    missingRequired: REQUIRED_FIELDS.filter((f) => !mapping[f]),
  };
}

// "₹1,200.50" / "Rs. 1200" / " 25 " -> number. Anything that is not clearly a number is returned as-is
// so the server can report it as an error on that row.
export function cleanNumber(v) {
  if (typeof v === "number") return v;
  if (v === undefined || v === null) return "";
  const s = String(v).trim();
  if (s === "") return "";
  const stripped = s.replace(/[₹$€£,\s]/g, "").replace(/^(rs\.?|inr)/i, "");
  if (stripped !== "" && /^-?\d*\.?\d+$/.test(stripped)) return Number(stripped);
  return s;
}

function cleanText(v) {
  if (v === undefined || v === null) return "";
  return String(v).trim();
}

/**
 * @param rawRows array of objects keyed by the spreadsheet's header names (what sheet_to_json returns)
 * @returns { rows, mapping, unmapped, missingRequired, skippedBlank }
 *   rows: [{ name, category, price, quantity, minimum_stock, supplier, _row }]  (_row = row number in the sheet)
 */
export function normalizeRows(rawRows) {
  const headerSet = new Set();
  rawRows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
  const headers = [...headerSet];
  const { mapping, unmapped, missingRequired } = mapHeaders(headers);

  const rows = [];
  let skippedBlank = 0;

  rawRows.forEach((raw, index) => {
    const isBlankRow = Object.values(raw).every((v) => String(v ?? "").trim() === "");
    if (isBlankRow) {
      skippedBlank++;
      return;
    }
    const pick = (field) => (mapping[field] ? raw[mapping[field]] : "");
    rows.push({
      name: cleanText(pick("name")),
      category: cleanText(pick("category")),
      price: cleanNumber(pick("price")),
      quantity: cleanNumber(pick("quantity")),
      minimum_stock: cleanNumber(pick("minimum_stock")),
      supplier: cleanText(pick("supplier")),
      _row: index + 2, // +2: spreadsheet row 1 is the header
    });
  });

  return { rows, mapping, unmapped, missingRequired, skippedBlank };
}
