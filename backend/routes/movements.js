const express = require("express");
const db = require("../config/db");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

const TYPES = ["OPENING", "PURCHASE", "SALE", "ADJUSTMENT"];

// GET /api/movements?product_id=3&type=SALE&limit=100&offset=0
router.get("/", verifyToken, async (req, res) => {
  try {
    const where = [];
    const params = [];

    if (req.query.product_id) {
      const pid = Number(req.query.product_id);
      if (!Number.isInteger(pid)) {
        return res.status(400).json({ message: "Invalid product_id" });
      }
      where.push("m.product_id = ?");
      params.push(pid);
    }

    if (req.query.type) {
      if (!TYPES.includes(req.query.type)) {
        return res.status(400).json({ message: "Invalid type" });
      }
      where.push("m.movement_type = ?");
      params.push(req.query.type);
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await db.query(
      `SELECT m.id, m.product_id, p.name AS product_name, m.movement_type,
              m.quantity_change, m.quantity_before, m.quantity_after,
              m.reason, m.reference_id, u.name AS user_name, m.created_at
       FROM stock_movements m
       JOIN products p ON m.product_id = p.id
       LEFT JOIN users u ON m.user_id = u.id
       ${whereSql}
       ORDER BY m.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
