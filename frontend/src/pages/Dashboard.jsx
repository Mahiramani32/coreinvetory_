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
import { palette, tooltipStyle, axisProps } from "../theme";
import { EmptyState, PageHeader, SkeletonRows, StatusTag, StockGauge, money } from "../ui/Bits";
import { IconClose } from "../ui/Icons";

function categoryOf(p) {
  return (p.category || "").trim() || "Uncategorized";
}

// Sold out first, then low stock, then the rest; closest to empty first inside each group.
const RANK = { "Out of Stock": 0, "Low Stock": 1, Available: 2 };
function byUrgency(a, b) {
  return (
    RANK[a.status] - RANK[b.status] ||
    Number(a.quantity) / (Number(a.minimum_stock) || 1) - Number(b.quantity) / (Number(b.minimum_stock) || 1)
  );
}

function Stat({ label, value, to, low }) {
  const body = (
    <>
      <div className="stat-label">{label}</div>
      <div className={`stat-value${low ? " is-low" : ""}`}>{value}</div>
    </>
  );
  return to ? (
    <Link to={to} className="stat">
      {body}
    </Link>
  ) : (
    <div className="stat">{body}</div>
  );
}

function ChartPanel({ title, hint, right, children }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">{title}</h2>
          {hint && <div className="panel-sub">{hint}</div>}
        </div>
        {right}
      </div>
      <div className="chart-box">{children}</div>
    </section>
  );
}

const ChartEmpty = ({ text }) => <div className="chart-empty">{text}</div>;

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
        const [d, p] = await Promise.all([api.get("/dashboard"), api.get("/products")]);
        setStats(d.data);
        setProducts(p.data);
      } catch {
        setError("Could not load the dashboard. Check that the server is running.");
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
      } catch {
        setChartError("Could not load the charts.");
      }
    }
    loadCharts();
  }, [days]);

  function toggleCategory(entry) {
    const name = entry?.payload?.category ?? entry?.category;
    if (!name) return;
    setCategory((current) => (current === name ? null : name));
  }

  if (error) return <div className="form-error">{error}</div>;
  if (!stats) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <div className="panel">
          <SkeletonRows rows={5} cols={4} />
        </div>
      </>
    );
  }

  const visible = products
    .filter((p) => (!category || categoryOf(p) === category) && (tab === "all" || p.status !== "Available"))
    .sort(byUrgency);

  const hasActivity = charts && charts.movement.some((m) => m.stockIn > 0 || m.stockOut > 0);
  const lowCount = Number(stats.lowStockItems) || 0;

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={
          lowCount > 0
            ? `${lowCount} ${lowCount === 1 ? "product needs" : "products need"} restocking.`
            : "Everything is above its minimum level."
        }
      />

      <div className="stack">
        <section className="panel stats" aria-label="Summary">
          <Stat label="Products" value={stats.totalProducts} to="/products" />
          <Stat label="Need restocking" value={stats.lowStockItems} low={lowCount > 0} to="/products?status=restock" />
          <Stat label="Units purchased" value={Number(stats.totalPurchased).toLocaleString("en-IN")} to="/purchases" />
          <Stat label="Units sold" value={Number(stats.totalSold).toLocaleString("en-IN")} to="/sales" />
          <Stat label="Stock value" value={charts ? money(charts.stockValue) : "-"} />
        </section>

        <section className="panel">
          <div className="panel-head">
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div className="seg" role="group" aria-label="Which products to show">
                <button aria-pressed={tab === "restock"} onClick={() => setTab("restock")}>
                  Needs restocking
                </button>
                <button aria-pressed={tab === "all"} onClick={() => setTab("all")}>
                  All products
                </button>
              </div>
              {category && (
                <span className="chip">
                  Category: {category}
                  <button aria-label="Clear category filter" onClick={() => setCategory(null)}>
                    <IconClose size={14} />
                  </button>
                </span>
              )}
            </div>
            <Link to="/purchases">Record a purchase</Link>
          </div>

          {visible.length === 0 ? (
            <EmptyState title={tab === "restock" ? "Nothing to reorder" : "No products found"}>
              {tab === "restock"
                ? "Every product is above its minimum stock level."
                : "Add products to start tracking stock."}
            </EmptyState>
          ) : (
            <div>
              {visible.map((p) => (
                <div className="board-row" key={p.id}>
                  <div>
                    <div className="board-name">{p.name}</div>
                    <div className="board-sub">{categoryOf(p)}</div>
                  </div>
                  <div className="board-level">
                    <StockGauge quantity={p.quantity} minimum={p.minimum_stock} status={p.status} />
                    <div className="board-level-text">
                      <strong>{p.quantity}</strong> in stock, minimum {p.minimum_stock}
                    </div>
                  </div>
                  <div className="board-sub">{p.supplier_name || "No supplier"}</div>
                  <StatusTag status={p.status} />
                  <Link className="btn btn-sm" to={`/purchases?product=${p.id}`}>
                    Order
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {chartError && <div className="form-error">{chartError}</div>}

        {charts && (
          <div className="charts">
            <ChartPanel title="Stock by category" hint="Click a bar to filter the list above">
              {charts.byCategory.length === 0 ? (
                <ChartEmpty text="No products yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.byCategory}>
                    <CartesianGrid stroke={palette.seamSoft} vertical={false} />
                    <XAxis dataKey="category" {...axisProps} />
                    <YAxis allowDecimals={false} {...axisProps} />
                    <Tooltip
                      {...tooltipStyle}
                      cursor={{ fill: palette.shelf }}
                      formatter={(v) => [v, "Units in stock"]}
                    />
                    <Bar dataKey="units" name="units" radius={[3, 3, 0, 0]} cursor="pointer" onClick={toggleCategory}>
                      {charts.byCategory.map((c) => (
                        <Cell
                          key={c.category}
                          fill={!category || category === c.category ? palette.tape : palette.tapeDim}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartPanel>

            <ChartPanel
              title="Stock movement"
              hint="Units bought and sold per day"
              right={
                <div className="seg" role="group" aria-label="Time range">
                  {[7, 30, 90].map((d) => (
                    <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>
                      {d}d
                    </button>
                  ))}
                </div>
              }
            >
              {!hasActivity ? (
                <ChartEmpty text={`No purchases or sales in the last ${days} days`} />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={charts.movement}>
                    <CartesianGrid stroke={palette.seamSoft} vertical={false} />
                    <XAxis dataKey="date" {...axisProps} tickFormatter={(d) => d.slice(5)} minTickGap={24} />
                    <YAxis allowDecimals={false} {...axisProps} />
                    <Tooltip {...tooltipStyle} />
                    <Legend wrapperStyle={{ color: palette.dust, fontSize: 13 }} />
                    <Line type="monotone" dataKey="stockIn" name="Stock in" stroke={palette.tape} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="stockOut" name="Stock out" stroke={palette.low} strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </ChartPanel>

            <ChartPanel title={`Top sellers, last ${days} days`} hint="Units sold">
              {charts.topSellers.length === 0 ? (
                <ChartEmpty text={`No sales in the last ${days} days`} />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.topSellers} layout="vertical">
                    <CartesianGrid stroke={palette.seamSoft} horizontal={false} />
                    <XAxis type="number" allowDecimals={false} {...axisProps} />
                    <YAxis type="category" dataKey="name" width={110} {...axisProps} />
                    <Tooltip {...tooltipStyle} cursor={{ fill: palette.shelf }} formatter={(v) => [v, "Units sold"]} />
                    <Bar dataKey="units" fill={palette.low} radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartPanel>

            <ChartPanel title="Stock value by category" hint="Units multiplied by price">
              {charts.byCategory.length === 0 ? (
                <ChartEmpty text="No products yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.byCategory}>
                    <CartesianGrid stroke={palette.seamSoft} vertical={false} />
                    <XAxis dataKey="category" {...axisProps} />
                    <YAxis {...axisProps} />
                    <Tooltip {...tooltipStyle} cursor={{ fill: palette.shelf }} formatter={(v) => [money(v), "Value"]} />
                    <Bar dataKey="value" fill={palette.ok} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartPanel>
          </div>
        )}
      </div>
    </>
  );
}
