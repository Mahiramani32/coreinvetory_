const express = require("express");
const db = require("../config/db");
const { verifyToken, adminOnly } = require("../middleware/auth");
const { recordMovement } = require("../utils/ledger");

const router = express.Router();

function getStatus(p) {
  if (p.quantity === 0) return "Out of Stock";
  if (p.quantity <= p.minimum_stock) return "Low Stock";
  return "Available";
}

router.get("/", verifyToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.*, s.name AS supplier_name
       FROM products p
       LEFT JOIN suppliers s ON p.supplier_id = s.id
       ORDER BY p.id DESC`
    );
    const products = rows.map((p) => ({ ...p, status: getStatus(p) }));
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/", verifyToken, adminOnly, async (req, res) => {
  const { name, category, price, minimum_stock, supplier_id } = req.body;
  const qty = Number(req.body.quantity || 0);

  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: "Product name is required" });
  }
  if (price === undefined || price === "" || Number.isNaN(Number(price)) || Number(price) < 0) {
    return res.status(400).json({ message: "Price must be a number, 0 or more" });
  }
  if (!Number.isInteger(qty) || qty < 0) {
    return res.status(400).json({ message: "Quantity must be a whole number, 0 or more" });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO products (name, category, price, quantity, minimum_stock, supplier_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [String(name).trim(), category, price, qty, minimum_stock || 5, supplier_id || null]
    );

    // Starting stock is recorded in the ledger as an OPENING balance.
    if (qty > 0) {
      await recordMovement(conn, {
        productId: result.insertId,
        type: "OPENING",
        before: 0,
        after: qty,
        reason: "Initial stock",
        userId: req.user.id,
      });
    }

    await conn.commit();
    res.status(201).json({ id: result.insertId, message: "Product added" });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

router.put("/:id", verifyToken, adminOnly, async (req, res) => {
  try {
    // Note: quantity is deliberately NOT editable here. Stock only changes through
    // purchases, sales or an adjustment, so every change is in the ledger.
    const { name, category, price, minimum_stock, supplier_id } = req.body;
    await db.query(
      `UPDATE products
       SET name=?, category=?, price=?, minimum_stock=?, supplier_id=?
       WHERE id=?`,
      [name, category, price, minimum_stock, supplier_id || null, req.params.id]
    );
    res.json({ message: "Product updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin-only stock correction (e.g. after a physical count). A reason is mandatory.
router.post("/:id/adjust", verifyToken, adminOnly, async (req, res) => {
  const newQty = Number(req.body.new_quantity);
  const reason = String(req.body.reason || "").trim();

  if (!Number.isInteger(newQty) || newQty < 0) {
    return res.status(400).json({ message: "New quantity must be a whole number, 0 or more" });
  }
  if (!reason) {
    return res.status(400).json({ message: "A reason is required for stock adjustments" });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      "SELECT quantity FROM products WHERE id = ? FOR UPDATE",
      [req.params.id]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ message: "Product not found" });
    }

    const before = rows[0].quantity;
    if (before === newQty) {
      await conn.rollback();
      return res.status(400).json({ message: "Quantity is already " + newQty });
    }

    await conn.query("UPDATE products SET quantity = ? WHERE id = ?", [newQty, req.params.id]);
    await recordMovement(conn, {
      productId: Number(req.params.id),
      type: "ADJUSTMENT",
      before,
      after: newQty,
      reason,
      userId: req.user.id,
    });

    await conn.commit();
    res.json({ message: `Stock adjusted from ${before} to ${newQty}` });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

router.delete("/:id", verifyToken, adminOnly, async (req, res) => {
  try {
    await db.query("DELETE FROM products WHERE id=?", [req.params.id]);
    res.json({ message: "Product deleted" });
  } catch (err) {
    res.status(400).json({
      message: "Cannot delete: this product has purchase, sale or stock history",
    });
  }
});

module.exports = router;
