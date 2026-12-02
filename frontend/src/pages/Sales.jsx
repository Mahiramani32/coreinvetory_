import { useEffect, useState } from "react";
import api from "../api";
import { useFeedback } from "../ui/Feedback";
import { EmptyState, Field, PageHeader, SkeletonRows, dateTime, money } from "../ui/Bits";

export default function Sales() {
  const { toast } = useFeedback();

  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ product_id: "", quantity: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadData() {
    try {
      const [sa, p] = await Promise.all([api.get("/sales"), api.get("/products")]);
      setSales(sa.data);
      setProducts(p.data);
    } catch {
      setError("Could not load data. Check that the server is running.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  const product = products.find((p) => String(p.id) === String(form.product_id));
  const qty = Number(form.quantity) || 0;
  const remaining = product ? Number(product.quantity) - qty : null;
  const tooMany = product && qty > 0 && remaining < 0;

  async function handleSubmit(e) {
    e.preventDefault();
    if (tooMany) return;
    setSaving(true);
    setError("");
    try {
      const res = await api.post("/sales", form);
      toast.ok(res.data.message || "Sale recorded");
      setForm({ product_id: "", quantity: "" });
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not record the sale.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Sales" subtitle="Stock that leaves the shelf." />

      <div className="split">
        <form className="panel" onSubmit={handleSubmit}>
          <div className="panel-head">
            <h2 className="panel-title">Record a sale</h2>
          </div>
          <div className="panel-body" style={{ display: "grid", gap: 16 }}>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <Field label="Product">
              <select className="field" name="product_id" value={form.product_id} onChange={handleChange} required>
                <option value="">Choose a product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.quantity} in stock)
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quantity sold">
              <input
                className="field"
                name="quantity"
                type="number"
                min="1"
                value={form.quantity}
                onChange={handleChange}
                required
              />
            </Field>

            {product && qty > 0 && (
              <div className="preview" aria-live="polite">
                <span>{tooMany ? `Only ${product.quantity} in stock` : "Stock after this sale"}</span>
                <strong className={tooMany ? "is-bad" : ""}>{tooMany ? "Too many" : remaining}</strong>
              </div>
            )}
            {product && qty > 0 && !tooMany && (
              <div className="hint">Sale total: {money(Number(product.price) * qty)}</div>
            )}

            <button className="btn btn-primary" disabled={saving || tooMany} style={{ height: 42 }}>
              {saving ? "Recording..." : "Record sale"}
            </button>
          </div>
        </form>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Recent sales</h2>
            <span className="panel-sub">{sales.length} recorded</span>
          </div>
          {loading ? (
            <SkeletonRows rows={5} cols={4} />
          ) : sales.length === 0 ? (
            <EmptyState title="No sales yet">Record your first sale and it will appear here.</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Product</th>
                    <th className="num">Quantity</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((sa) => (
                    <tr key={sa.id}>
                      <td className="cell-sub">{dateTime(sa.sale_date)}</td>
                      <td style={{ fontWeight: 600 }}>{sa.product_name}</td>
                      <td className="num delta-down">-{sa.quantity}</td>
                      <td className="num">{money(sa.price * sa.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
