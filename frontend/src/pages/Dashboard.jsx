import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from "recharts";
import api from "../api";

const statusColors = {
  Available: "bg-green-100 text-green-800",
  "Low Stock": "bg-yellow-100 text-yellow-800",
  "Out of Stock": "bg-red-100 text-red-800",
};

const COLORS = {
  bar: "#2563eb",
  barMuted: "#bfdbfe",
  stockIn: "#16a34a",
  stockOut: "#dc2626",
  top: "#7c3aed",
};

function categoryOf(p) {
  return (p.category || "").trim() || "Uncategorized";
}

function Card({ title, value, color }) {
  return (
    <div className="bg-white p-6 rounded shadow">
      <p className="text-gray-500 text-sm">{title}</p>
      <p className={`text-3xl font-bold mt-2 ${color}`}>{value}</p>
    </div>
  );
}

function ChartBox({ title, hint, right, children }) {
  return (
    <div className="bg-white rounded shadow p-4">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {hint && <p className="text-xs text-gray-500">{hint}</p>}
        </div>
        {right}
      </div>
      <div className="h-64">{children}</div>
    </div>
  );
}

function Empty({ text }) {
  return (
    <div className="h-full flex items-center justify-center text-gray-500 text-sm">
      {text}
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState("");

  const [charts, setCharts] = useState(null);
  const [chartError, setChartError] = useState("");
  const [days, setDays] = useState(30);

  const [category, setCategory] = useState(null); // set by clicking a bar
  const [tab, setTab] = useState("restock"); // "restock" | "all"

  useEffect(() => {
    async function loadData() {
      try {
        const [d, p] = await Promise.all([
          api.get("/dashboard"),
          api.get("/products"),
        ]);
        setStats(d.data);
        setProducts(p.data);
      } catch (err) {
        setError("Could not load dashboard");
      }
    }
    loadData();
  }, []);

  // Charts load separately, so a chart problem never breaks the rest of the page.
  useEffect(() => {
    async function loadCharts() {
      try {
        const res = await api.get("/dashboard/charts", { params: { days } });
        setCharts(res.data);
        setChartError("");
      } catch (err) {
        setChartError("Could not load charts");
      }
    }
    loadCharts();
  }, [days]);

  function toggleCategory(entry) {
    const name = entry?.payload?.category ?? entry?.category;
    if (!name) return;
    setCategory((current) => (current === name ? null : name));
  }

  const visible = products.filter(
    (p) =>
      (!category || categoryOf(p) === category) &&
      (tab === "all" || p.status !== "Available")
  );

  if (error) return <p className="text-red-600">{error}</p>;
  if (!stats) return <p className="text-gray-500">Loading...</p>;

  const hasActivity =
    charts && charts.movement.some((m) => m.stockIn > 0 || m.stockOut > 0);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Dashboard</h1>

      <div className="grid grid-cols-5 gap-4 mb-6">
        <Card title="Total Products" value={stats.totalProducts} color="text-blue-600" />
        <Card title="Low Stock Items" value={stats.lowStockItems} color="text-yellow-600" />
        <Card title="Total Purchased" value={stats.totalPurchased} color="text-green-600" />
        <Card title="Total Sold" value={stats.totalSold} color="text-purple-600" />
        <Card
          title="Stock Value"
          value={charts ? `₹${charts.stockValue.toLocaleString("en-IN")}` : "-"}
          color="text-gray-800"
        />
      </div>

      {chartError && <p className="text-red-600 mb-4">{chartError}</p>}

      {charts && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          <ChartBox
            title="Stock by category"
            hint="Click a bar to filter the table below"
          >
            {charts.byCategory.length === 0 ? (
              <Empty text="No products yet" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.byCategory}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(v, name) => [v, name === "units" ? "Units in stock" : name]}
                  />
                  <Bar
                    dataKey="units"
                    name="units"
                    radius={[4, 4, 0, 0]}
                    cursor="pointer"
                    onClick={toggleCategory}
                  >
                    {charts.byCategory.map((c) => (
                      <Cell
                        key={c.category}
                        fill={
                          !category || category === c.category
                            ? COLORS.bar
                            : COLORS.barMuted
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartBox>

          <ChartBox
            title="Stock movement"
            hint="Units bought vs sold per day"
            right={
              <div className="flex gap-1">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    onClick={() => setDays(d)}
                    className={`px-2 py-1 text-xs rounded ${
                      days === d
                        ? "bg-blue-600 text-white"
                        : "bg-gray-100 hover:bg-gray-200"
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            }
          >
            {!hasActivity ? (
              <Empty text={`No purchases or sales in the last ${days} days`} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.movement}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11 }}
                    tickFormatter={(d) => d.slice(5)}
                    minTickGap={20}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="stockIn"
                    name="Stock in"
                    stroke={COLORS.stockIn}
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="stockOut"
                    name="Stock out"
                    stroke={COLORS.stockOut}
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </ChartBox>

          <ChartBox title={`Top sellers (last ${days} days)`} hint="Units sold">
            {charts.topSellers.length === 0 ? (
              <Empty text={`No sales in the last ${days} days`} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.topSellers} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fontSize: 12 }}
                  />
                  <Tooltip formatter={(v) => [v, "Units sold"]} />
                  <Bar dataKey="units" fill={COLORS.top} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartBox>

          <ChartBox title="Stock value by category" hint="Units × price (₹)">
            {charts.byCategory.length === 0 ? (
              <Empty text="No products yet" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.byCategory}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(v) => [`₹${Number(v).toLocaleString("en-IN")}`, "Value"]}
                  />
                  <Bar dataKey="value" fill={COLORS.stockIn} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartBox>
        </div>
      )}

      <div className="bg-white rounded shadow">
        <div className="p-4 border-b flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="flex gap-1">
              <button
                onClick={() => setTab("restock")}
                className={`px-3 py-1 text-sm rounded ${
                  tab === "restock"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 hover:bg-gray-200"
                }`}
              >
                Needs restocking
              </button>
              <button
                onClick={() => setTab("all")}
                className={`px-3 py-1 text-sm rounded ${
                  tab === "all"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 hover:bg-gray-200"
                }`}
              >
                All products
              </button>
            </div>
            {category && (
              <button
                onClick={() => setCategory(null)}
                className="text-sm bg-blue-50 text-blue-700 px-2 py-1 rounded hover:bg-blue-100"
              >
                Category: {category} ✕
              </button>
            )}
          </div>
          <Link to="/purchases" className="text-blue-600 text-sm hover:underline">
            Record purchase →
          </Link>
        </div>
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">Category</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Minimum</th>
              <th className="p-3">Supplier</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan="6" className="p-4 text-center text-gray-500">
                  {tab === "restock"
                    ? "All products are well stocked"
                    : "No products found"}
                </td>
              </tr>
            )}
            {visible.map((p) => (
              <tr key={p.id} className="border-b">
                <td className="p-3">{p.name}</td>
                <td className="p-3">{categoryOf(p)}</td>
                <td className="p-3">{p.quantity}</td>
                <td className="p-3">{p.minimum_stock}</td>
                <td className="p-3">{p.supplier_name || "-"}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded text-sm ${statusColors[p.status]}`}>
                    {p.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
