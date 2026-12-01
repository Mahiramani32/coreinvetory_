const express = require("express");
const db = require("../config/db");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

router.get("/", verifyToken, async (req, res) => {
  try {
    const [[products]] = await db.query("SELECT COUNT(*) AS total FROM products");
    const [[lowStock]] = await db.query(
      "SELECT COUNT(*) AS total FROM products WHERE quantity <= minimum_stock"
    );
    const [[purchases]] = await db.query(
      "SELECT COALESCE(SUM(quantity), 0) AS total FROM purchases"
    );
    const [[sales]] = await db.query(
      "SELECT COALESCE(SUM(quantity), 0) AS total FROM sales"
    );

    res.json({
      totalProducts: products.total,
      lowStockItems: lowStock.total,
      totalPurchased: Number(purchases.total),
      totalSold: Number(sales.total),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// "YYYY-MM-DD" in local time (matches DATE_FORMAT output from MySQL)
function ymd(date) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

// GET /api/dashboard/charts?days=7|30|90
// Data for the dashboard charts. Reads the sales and purchases tables directly,
// so it also works for data recorded before the stock ledger existed.
router.get("/charts", verifyToken, async (req, res) => {
  try {
    const requested = Number(req.query.days);
    const days = [7, 30, 90].includes(requested) ? requested : 30;
    const back = days - 1; // today counts as one of the days

    const [categoryRows] = await db.query(
      `SELECT COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized') AS category_name,
              COUNT(*) AS products,
              COALESCE(SUM(quantity), 0) AS units,
              COALESCE(SUM(quantity * price), 0) AS value
       FROM products
       GROUP BY category_name
       ORDER BY units DESC`
    );

    const [[valueRow]] = await db.query(
      "SELECT COALESCE(SUM(quantity * price), 0) AS total FROM products"
    );

    const [soldRows] = await db.query(
      `SELECT DATE_FORMAT(sale_date, '%Y-%m-%d') AS d, SUM(quantity) AS units
       FROM sales
       WHERE sale_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY d`,
      [back]
    );

    const [boughtRows] = await db.query(
      `SELECT DATE_FORMAT(purchase_date, '%Y-%m-%d') AS d, SUM(quantity) AS units
       FROM purchases
       WHERE purchase_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY d`,
      [back]
    );

    const [topRows] = await db.query(
      `SELECT p.id, p.name, SUM(sa.quantity) AS units
       FROM sales sa
       JOIN products p ON sa.product_id = p.id
       WHERE sa.sale_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY p.id, p.name
       ORDER BY units DESC
       LIMIT 5`,
      [back]
    );

    // One point per day, with zeros for days that had no activity.
    const sold = new Map(soldRows.map((r) => [r.d, Number(r.units)]));
    const bought = new Map(boughtRows.map((r) => [r.d, Number(r.units)]));
    const movement = [];
    const today = new Date();
    for (let i = back; i >= 0; i--) {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = ymd(day);
      movement.push({
        date: key,
        stockIn: bought.get(key) || 0,
        stockOut: sold.get(key) || 0,
      });
    }

    res.json({
      days,
      stockValue: Number(valueRow.total),
      byCategory: categoryRows.map((r) => ({
        category: r.category_name,
        products: Number(r.products),
        units: Number(r.units),
        value: Number(r.value),
      })),
      movement,
      topSellers: topRows.map((r) => ({ id: r.id, name: r.name, units: Number(r.units) })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
