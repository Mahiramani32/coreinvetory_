const express = require("express");
const db = require("../config/db");
const { verifyToken } = require("../middleware/auth");
const { recordMovement } = require("../utils/ledger");

const router = express.Router();

router.get("/", verifyToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT pu.id, pu.quantity, pu.purchase_date,
              p.name AS product_name, s.name AS supplier_name
       FROM purchases pu
       JOIN products p ON pu.product_id = p.id
       LEFT JOIN suppliers s ON pu.supplier_id = s.id
       ORDER BY pu.id DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/", verifyToken, async (req, res) => {
  const { product_id, supplier_id } = req.body;
  const qty = Number(req.body.quantity);

  if (!product_id || !Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({ message: "Product and a whole quantity above 0 are required" });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // FOR UPDATE: lock the row so the "before" quantity we record is accurate.
    const [products] = await conn.query(
      "SELECT supplier_id, quantity FROM products WHERE id = ? FOR UPDATE",
      [product_id]
    );
    if (products.length === 0) {
      await conn.rollback();
      return res.status(404).json({ message: "Product not found" });
    }

    const before = products[0].quantity;
    const finalSupplier = supplier_id || products[0].supplier_id;

    const [purchase] = await conn.query(
      "INSERT INTO purchases (product_id, supplier_id, quantity) VALUES (?, ?, ?)",
      [product_id, finalSupplier, qty]
    );
    await conn.query("UPDATE products SET quantity = quantity + ? WHERE id = ?", [qty, product_id]);
    await recordMovement(conn, {
      productId: product_id,
      type: "PURCHASE",
      before,
      after: before + qty,
      referenceId: purchase.insertId,
      userId: req.user.id,
    });

    await conn.commit();
    res.status(201).json({ message: "Purchase recorded, stock updated" });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

module.exports = router;
