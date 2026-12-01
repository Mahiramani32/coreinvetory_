const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { loadRoute, callHandler } = require("../test-helpers/loadRoute");

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => {
  const t = new Date();
  return ymd(new Date(t.getFullYear(), t.getMonth(), t.getDate() - n));
};

function makeDb(calls) {
  return {
    async query(sql, params = []) {
      sql = sql.replace(/\s+/g, " ").trim();
      calls.push({ sql, params });
      if (/GROUP BY category_name/.test(sql)) {
        return [[
          { category_name: "Electronics", products: 2, units: "120", value: "45000.00" },
          { category_name: "Uncategorized", products: 1, units: "5", value: "50.00" },
        ]];
      }
      if (/COALESCE\(SUM\(quantity \* price\), 0\) AS total FROM products/.test(sql)) return [[{ total: "45050.00" }]];
      if (/FROM sales WHERE/.test(sql)) return [[{ d: daysAgo(0), units: "4" }, { d: daysAgo(2), units: "1" }]];
      if (/FROM purchases WHERE/.test(sql)) return [[{ d: daysAgo(1), units: "10" }]];
      if (/JOIN products p/.test(sql)) return [[{ id: 1, name: "headphones", units: "5" }]];
      throw new Error("unexpected SQL: " + sql);
    },
  };
}

describe("GET /dashboard/charts", () => {
  test("returns one point per day with zeros on quiet days, oldest first", async () => {
    const calls = [];
    const handler = loadRoute("dashboard.js", makeDb(calls))["GET /charts"];
    const r = await callHandler(handler, { query: { days: "7" } });

    assert.equal(r.code, 200);
    assert.equal(r.body.days, 7);
    assert.equal(r.body.movement.length, 7);
    assert.deepEqual(r.body.movement[6], { date: daysAgo(0), stockIn: 0, stockOut: 4 });
    assert.deepEqual(r.body.movement[5], { date: daysAgo(1), stockIn: 10, stockOut: 0 });
    assert.deepEqual(r.body.movement[4], { date: daysAgo(2), stockIn: 0, stockOut: 1 });
    assert.deepEqual(r.body.movement[0], { date: daysAgo(6), stockIn: 0, stockOut: 0 });
    const dates = r.body.movement.map((m) => m.date);
    assert.deepEqual(dates, [...dates].sort());
  });

  test("returns numbers, not strings, and maps categories", async () => {
    const handler = loadRoute("dashboard.js", makeDb([]))["GET /charts"];
    const { body } = await callHandler(handler, { query: { days: "30" } });
    assert.equal(typeof body.stockValue, "number");
    assert.equal(body.stockValue, 45050);
    assert.deepEqual(body.byCategory[0], { category: "Electronics", products: 2, units: 120, value: 45000 });
    assert.deepEqual(body.topSellers, [{ id: 1, name: "headphones", units: 5 }]);
  });

  test("looks back days-1 days so that today counts as one of the days", async () => {
    const calls = [];
    const handler = loadRoute("dashboard.js", makeDb(calls))["GET /charts"];
    await callHandler(handler, { query: { days: "7" } });
    const dated = calls.filter((c) => /INTERVAL/.test(c.sql));
    assert.equal(dated.length, 3);
    assert.ok(dated.every((c) => c.params[0] === 6));
  });

  for (const [input, expected] of [["30", 30], ["90", 90], ["5", 30], ["abc", 30], [undefined, 30], ["-7", 30]]) {
    test(`days=${input} gives ${expected} points`, async () => {
      const handler = loadRoute("dashboard.js", makeDb([]))["GET /charts"];
      const { body } = await callHandler(handler, { query: { days: input } });
      assert.equal(body.movement.length, expected);
    });
  }
});
