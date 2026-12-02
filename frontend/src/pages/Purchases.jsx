import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api";
import { useFeedback } from "../ui/Feedback";
import { EmptyState, Field, PageHeader, SkeletonRows, dateTime } from "../ui/Bits";

export default function Purchases() {
  const { toast } = useFeedback();
  const [params] = useSearchParams();

  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  // The dashboard's "Order" button links here with ?product=ID
  const [form, setForm] = useState({ product_id: params.get("product") || "", supplier_id: "", quantity: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadData() {
    try {
      const [pu, p, s] = await Promise.all([api.get("/purchases"), api.get("/products"), api.get("/suppliers")]);
      setPurchases(pu.data);
      setProducts(p.data);
      setSuppliers(s.data);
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

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await api.post("/purchases", form);
      toast.ok(res.data.message || "Purchase recorded");
      setForm({ product_id: "", supplier_id: "", quantity: "" });
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not record the purchase.");
    } finally {
      setSaving(false);
    }
  }

  const product = products.find((p) => String(p.id) === String(form.product_id));
  const qty = Number(form.quantity) || 0;

  return (
    <>
      <PageHeader title="Purchases" subtitle="Stock you receive from suppliers." />

      <div className="split">
        <form className="panel" onSubmit={handleSubmit}>
          <div className="panel-head">
            <h2 className="panel-title">Record a purchase</h2>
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
            <Field label="Supplier" hint="Leave empty to use the product's own supplier">
              <select className="field" name="supplier_id" value={form.supplier_id} onChange={handleChange}>
                <option value="">Product's supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quantity received">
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
                <span>Stock after this purchase</span>
                <strong>{Number(product.quantity) + qty}</strong>
              </div>
            )}

            <button className="btn btn-primary" disabled={saving} style={{ height: 42 }}>
              {saving ? "Recording..." : "Record purchase"}
            </button>
          </div>
        </form>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Recent purchases</h2>
            <span className="panel-sub">{purchases.length} recorded</span>
          </div>
          {loading ? (
            <SkeletonRows rows={5} cols={4} />
          ) : purchases.length === 0 ? (
            <EmptyState title="No purchases yet">Record your first delivery and it will appear here.</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Product</th>
                    <th>Supplier</th>
                    <th className="num">Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((pu) => (
                    <tr key={pu.id}>
                      <td className="cell-sub">{dateTime(pu.purchase_date)}</td>
                      <td style={{ fontWeight: 600 }}>{pu.product_name}</td>
                      <td>{pu.supplier_name || "-"}</td>
                      <td className="num delta-up">+{pu.quantity}</td>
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
