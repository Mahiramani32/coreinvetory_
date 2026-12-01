// Writes one row to the stock ledger.
// IMPORTANT: always call this with the SAME connection that is inside the
// transaction, so the stock change and its ledger row commit (or roll back) together.
async function recordMovement(conn, { productId, type, before, after, reason, referenceId, userId }) {
  await conn.query(
    `INSERT INTO stock_movements
       (product_id, movement_type, quantity_change, quantity_before, quantity_after, reason, reference_id, user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [productId, type, after - before, before, after, reason || null, referenceId || null, userId || null]
  );
}

module.exports = { recordMovement };
