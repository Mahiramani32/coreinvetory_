import { useEffect, useState } from "react";
import api from "../api";
import Drawer from "../ui/Drawer";
import { useFeedback } from "../ui/Feedback";
import { EmptyState, Field, PageHeader, SkeletonRows, dateTime } from "../ui/Bits";
import { IconSlider } from "../ui/Icons";

const TYPE_TAG = {
  OPENING: "tag-muted",
  PURCHASE: "tag-info",
  SALE: "tag-low",
  ADJUSTMENT: "tag-muted",
};
const TYPE_LABEL = { OPENING: "Opening", PURCHASE: "Purchase", SALE: "Sale", ADJUSTMENT: "Adjustment" };

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("user")) || {};
  } catch {
    return {};
  }
}

const emptyAdjust = { product_id: "", new_quantity: "", reason: "" };

export default function History() {
  const isAdmin = readUser().role === "admin";
  const { toast } = useFeedback();

  const [movements, setMovements] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filters, setFilters] = useState({ product_id: "", type: "" });
  const [showAdjust, setShowAdjust] = useState(false);
  const [adjust, setAdjust] = useState(emptyAdjust);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadMovements(f = filters) {
    try {
      const params = {};
      if (f.product_id) params.product_id = f.product_id;
      if (f.type) params.type = f.type;
      const res = await api.get("/movements", { params });
      setMovements(res.data);
      setLoadError("");
    } catch {
      setLoadError("Could not load history. Check that the server is running.");
    } finally {
      setLoading(false);
    }
  }

  async function loadProducts() {
    try {
      const res = await api.get("/products");
      setProducts(res.data);
    } catch {
      setLoadError("Could not load products.");
    }
  }

  useEffect(() => {
    loadProducts();
    loadMovements();
  }, []);

  function handleFilter(e) {
    const next = { ...filters, [e.target.name]: e.target.value };
    setFilters(next);
    loadMovements(next);
  }

  function handleAdjustChange(e) {
    setAdjust({ ...adjust, [e.target.name]: e.target.value });
  }

  function closeAdjust() {
    setShowAdjust(false);
    setFormError("");
  }

  async function handleAdjust(e) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const res = await api.post(`/products/${adjust.product_id}/adjust`, {
        new_quantity: adjust.new_quantity,
        reason: adjust.reason,
      });
      toast.ok(res.data.message || "Stock adjusted");
      setAdjust(emptyAdjust);
      closeAdjust();
      loadProducts();
      loadMovements();
    } catch (err) {
      setFormError(err.response?.data?.message || "Could not adjust the stock.");
    } finally {
      setSaving(false);
    }
  }

  const adjProduct = products.find((p) => String(p.id) === String(adjust.product_id));
  const diff = adjProduct && adjust.new_quantity !== "" ? Number(adjust.new_quantity) - Number(adjProduct.quantity) : null;
  const filtered = filters.product_id !== "" || filters.type !== "";

  return (
    <>
      <PageHeader
        title="Stock history"
        subtitle="Every stock change is recorded here and cannot be edited or deleted."
        actions={
          isAdmin && (
            <button className="btn" onClick={() => setShowAdjust(true)}>
              <IconSlider size={16} /> Adjust stock
            </button>
          )
        }
      />

      {loadError && (
        <div className="form-error" style={{ marginBottom: 16 }}>
          {loadError}
        </div>
      )}

      <div className="toolbar">
        <select className="field" name="product_id" aria-label="Filter by product" value={filters.product_id} onChange={handleFilter}>
          <option value="">All products</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select className="field" name="type" aria-label="Filter by type" value={filters.type} onChange={handleFilter}>
          <option value="">All types</option>
          {Object.entries(TYPE_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <span className="spacer">{movements.length} entries</span>
      </div>

      <div className="panel">
        {loading ? (
          <SkeletonRows rows={6} cols={5} />
        ) : movements.length === 0 ? (
          <EmptyState title={filtered ? "Nothing matches" : "No stock movements yet"}>
            {filtered ? "Try a different product or type." : "Purchases, sales and adjustments will be listed here."}
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Type</th>
                  <th className="num">Change</th>
                  <th className="num">Before to after</th>
                  <th>Reason</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="cell-sub">{dateTime(m.created_at)}</td>
                    <td style={{ fontWeight: 600 }}>{m.product_name}</td>
                    <td>
                      <span className={`tag ${TYPE_TAG[m.movement_type] || "tag-muted"}`}>
                        {TYPE_LABEL[m.movement_type] || m.movement_type}
                      </span>
                    </td>
                    <td className={`num ${m.quantity_change > 0 ? "delta-up" : "delta-down"}`}>
                      {m.quantity_change > 0 ? "+" : ""}
                      {m.quantity_change}
                    </td>
                    <td className="num cell-sub">
                      {m.quantity_before} to {m.quantity_after}
                    </td>
                    <td className="cell-sub">{m.reason || "-"}</td>
                    <td className="cell-sub">{m.user_name || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdjust && (
        <Drawer
          title="Adjust stock"
          onClose={closeAdjust}
          footer={
            <>
              <button type="button" className="btn" onClick={closeAdjust}>
                Cancel
              </button>
              <button type="submit" form="adjust-form" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving..." : "Save adjustment"}
              </button>
            </>
          }
        >
          <form id="adjust-form" className="drawer-body" onSubmit={handleAdjust}>
            <p className="hint">Use this after a physical count. The old and new numbers are both kept in history.</p>
            {formError && (
              <div className="form-error" role="alert">
                {formError}
              </div>
            )}
            <Field label="Product">
              <select className="field" name="product_id" value={adjust.product_id} onChange={handleAdjustChange} required>
                <option value="">Choose a product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.quantity} now)
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Counted quantity">
              <input
                className="field"
                name="new_quantity"
                type="number"
                min="0"
                value={adjust.new_quantity}
                onChange={handleAdjustChange}
                required
              />
            </Field>
            {diff !== null && (
              <div className="preview" aria-live="polite">
                <span>Change from current stock</span>
                <strong>{diff > 0 ? `+${diff}` : diff}</strong>
              </div>
            )}
            <Field label="Reason">
              <input
                className="field"
                name="reason"
                placeholder="For example: physical count"
                value={adjust.reason}
                onChange={handleAdjustChange}
                required
              />
            </Field>
          </form>
        </Drawer>
      )}
    </>
  );
}
