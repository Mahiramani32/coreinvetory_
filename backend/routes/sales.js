const express = require("express");
const db = require("../config/db");
const { verifyToken } = require("../middleware/auth");
const { recordMovement } = require("../utils/ledger");

const router = express.Router();

router.get("/", verifyToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT sa.id, sa.quantity, sa.sale_date, p.name AS product_name, p.price
       FROM sales sa
       JOIN products p ON sa.product_id = p.id
       ORDER BY sa.id DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/", verifyToken, async (req, res) => {
  const { product_id } = req.body;
  const qty = Number(req.body.quantity);

  if (!product_id || !Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({ message: "Product and a whole quantity above 0 are required" });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Lock the product row so two simultaneous sales cannot both take the last item.
    const [products] = await conn.query(
      "SELECT quantity FROM products WHERE id = ? FOR UPDATE",
      [product_id]
    );
    if (products.length === 0) {
      await conn.rollback();
      return res.status(404).json({ message: "Product not found" });
    }

    const before = products[0].quantity;
    if (before < qty) {
      await conn.rollback();
      return res.status(400).json({
        message: `Not enough stock. Only ${before} available`,
      });
    }

    const [sale] = await conn.query(
      "INSERT INTO sales (product_id, quantity) VALUES (?, ?)",
      [product_id, qty]
    );
    await conn.query("UPDATE products SET quantity = quantity - ? WHERE id = ?", [qty, product_id]);
    await recordMovement(conn, {
      productId: product_id,
      type: "SALE",
      before,
      after: before - qty,
      referenceId: sale.insertId,
      userId: req.user.id,
    });

    await conn.commit();
    res.status(201).json({ message: "Sale recorded, stock updated" });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

module.exports = router;
