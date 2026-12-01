const express = require("express");
const db = require("../config/db");
const { verifyToken, adminOnly } = require("../middleware/auth");
const { recordMovement } = require("../utils/ledger");
const { MAX_ROWS, validateProductRows, summarize } = require("../utils/importValidation");

const router = express.Router();

// POST /api/import/products
// body: { rows: [{ name, category, price, quantity, minimum_stock, supplier }], dry_run: true|false }
//  - dry_run true  -> only validate and return a preview, nothing is saved
//  - dry_run false -> save every valid row in ONE transaction (all or nothing),
//                     and write an OPENING row to the stock ledger for each product with stock
router.post("/products", verifyToken, adminOnly, async (req, res) => {
  const { rows } = req.body;
  const dryRun = req.body.dry_run === true;

  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ message: "No rows to import" });
  }
  if (rows.length > MAX_ROWS) {
    return res.status(400).json({ message: `Too many rows. Import at most ${MAX_ROWS} at a time` });
  }

  let conn;
  try {
    const [products] = await db.query("SELECT name FROM products");
    const [suppliers] = await db.query("SELECT id, name FROM suppliers");

    const existingNames = new Set(products.map((p) => String(p.name).trim().toLowerCase()));
    const supplierByName = new Map(suppliers.map((s) => [String(s.name).trim().toLowerCase(), s.id]));

    const results = validateProductRows(rows, { existingNames, supplierByName });
    const summary = summarize(results);
    const preview = results.map(({ data, ...rest }) => rest); // never send internal data back

    if (dryRun) {
      return res.json({ dry_run: true, summary, results: preview });
    }

    const valid = results.filter((r) => r.status === "ok");
    if (valid.length === 0) {
      return res.status(400).json({ message: "Nothing to import. Fix the errors or remove duplicates", summary, results: preview });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    for (const r of valid) {
      const d = r.data;
      const [inserted] = await conn.query(
        `INSERT INTO products (name, category, price, quantity, minimum_stock, supplier_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [d.name, d.category, d.price, d.quantity, d.minimum_stock, d.supplier_id]
      );
      if (d.quantity > 0) {
        await recordMovement(conn, {
          productId: inserted.insertId,
          type: "OPENING",
          before: 0,
          after: d.quantity,
          reason: "Imported from file",
          userId: req.user.id,
        });
      }
    }

    await conn.commit();
    res.status(201).json({
      imported: valid.length,
      message: `Imported ${valid.length} product${valid.length === 1 ? "" : "s"}`,
      summary,
      results: preview,
    });
  } catch (err) {
    if (conn) await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;
