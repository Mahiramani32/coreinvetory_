// A tiny in-memory stand-in for the MySQL database, with real transaction behaviour
// (rollback restores the data). It understands only the queries our routes use, and throws on
// anything else, so a changed query shows up as a failing test instead of being silently ignored.

function createFakeDb({ products = [], suppliers = [] } = {}) {
  const state = {
    products: new Map(products.map((p) => [p.id, { supplier_id: null, ...p }])),
    suppliers,
    sales: [],
    purchases: [],
    ledger: [],
    nextProductId: 1000,
    failOnProductInsert: 0, // set to N to make the Nth product insert throw
    productInserts: 0,
    tx: "none", // none | open | committed | rolled back
    snapshot: null,
  };

  const snapshot = () =>
    JSON.stringify({
      products: [...state.products],
      sales: state.sales,
      purchases: state.purchases,
      ledger: state.ledger,
      nextProductId: state.nextProductId,
    });

  const conn = {
    async beginTransaction() {
      state.tx = "open";
      state.snapshot = snapshot();
    },
    async commit() {
      state.tx = "committed";
    },
    async rollback() {
      const s = JSON.parse(state.snapshot);
      state.products = new Map(s.products);
      state.sales = s.sales;
      state.purchases = s.purchases;
      state.ledger = s.ledger;
      state.nextProductId = s.nextProductId;
      state.tx = "rolled back";
    },
    release() {},

    async query(sql, p = []) {
      sql = sql.replace(/\s+/g, " ").trim();

      if (/^SELECT quantity FROM products WHERE id = \? FOR UPDATE/.test(sql)) {
        const row = state.products.get(Number(p[0]));
        return [row ? [{ quantity: row.quantity }] : []];
      }
      if (/^SELECT supplier_id, quantity FROM products WHERE id = \? FOR UPDATE/.test(sql)) {
        const row = state.products.get(Number(p[0]));
        return [row ? [{ supplier_id: row.supplier_id, quantity: row.quantity }] : []];
      }
      if (/^SELECT name FROM products$/.test(sql)) {
        return [[...state.products.values()].map((r) => ({ name: r.name }))];
      }
      if (/^SELECT id, name FROM suppliers$/.test(sql)) {
        return [state.suppliers];
      }
      if (/^INSERT INTO sales/.test(sql)) {
        state.sales.push({ product_id: p[0], quantity: p[1] });
        return [{ insertId: state.sales.length }];
      }
      if (/^INSERT INTO purchases/.test(sql)) {
        state.purchases.push({ product_id: p[0], supplier_id: p[1], quantity: p[2] });
        return [{ insertId: state.purchases.length }];
      }
      if (/^INSERT INTO products/.test(sql)) {
        state.productInserts += 1;
        if (state.failOnProductInsert && state.productInserts === state.failOnProductInsert) {
          throw new Error("simulated database failure");
        }
        const id = state.nextProductId++;
        state.products.set(id, {
          id,
          name: p[0],
          category: p[1],
          price: p[2],
          quantity: p[3],
          minimum_stock: p[4],
          supplier_id: p[5],
        });
        return [{ insertId: id }];
      }
      if (/^UPDATE products SET quantity = quantity - \?/.test(sql)) {
        state.products.get(Number(p[1])).quantity -= p[0];
        return [{}];
      }
      if (/^UPDATE products SET quantity = quantity \+ \?/.test(sql)) {
        state.products.get(Number(p[1])).quantity += p[0];
        return [{}];
      }
      if (/^UPDATE products SET quantity = \? WHERE id = \?/.test(sql)) {
        state.products.get(Number(p[1])).quantity = p[0];
        return [{}];
      }
      if (/^INSERT INTO stock_movements/.test(sql)) {
        state.ledger.push({
          product_id: p[0],
          type: p[1],
          change: p[2],
          before: p[3],
          after: p[4],
          reason: p[5],
          reference_id: p[6],
          user_id: p[7],
        });
        return [{}];
      }
      throw new Error("FakeDb: unexpected SQL: " + sql);
    },
  };

  const db = { getConnection: async () => conn, query: conn.query };
  return { db, state };
}

module.exports = { createFakeDb };
