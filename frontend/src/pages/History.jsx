import { useEffect, useState } from "react";
import api from "../api";

const TYPE_STYLES = {
  OPENING: "bg-gray-100 text-gray-700",
  PURCHASE: "bg-green-100 text-green-800",
  SALE: "bg-red-100 text-red-800",
  ADJUSTMENT: "bg-amber-100 text-amber-800",
};

export default function History() {
  const user = JSON.parse(localStorage.getItem("user"));
  const isAdmin = user?.role === "admin";

  const [movements, setMovements] = useState([]);
  const [products, setProducts] = useState([]);
  const [filters, setFilters] = useState({ product_id: "", type: "" });
  const [adjust, setAdjust] = useState({ product_id: "", new_quantity: "", reason: "" });
  const [message, setMessage] = useState({ text: "", ok: true });

  async function loadMovements(f = filters) {
    try {
      const params = {};
      if (f.product_id) params.product_id = f.product_id;
      if (f.type) params.type = f.type;
      const res = await api.get("/movements", { params });
      setMovements(res.data);
    } catch (err) {
      setMessage({ text: "Could not load history", ok: false });
    }
  }

  async function loadProducts() {
    try {
      const res = await api.get("/products");
      setProducts(res.data);
    } catch (err) {
      setMessage({ text: "Could not load products", ok: false });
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

  async function handleAdjust(e) {
    e.preventDefault();
    try {
      const res = await api.post(`/products/${adjust.product_id}/adjust`, {
        new_quantity: adjust.new_quantity,
        reason: adjust.reason,
      });
      setMessage({ text: res.data.message, ok: true });
      setAdjust({ product_id: "", new_quantity: "", reason: "" });
      loadProducts();
      loadMovements();
    } catch (err) {
      setMessage({
        text: err.response?.data?.message || "Something went wrong",
        ok: false,
      });
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">Stock History</h1>
      <p className="text-gray-600 mb-6">
        Every stock change is recorded here and can never be edited or deleted.
      </p>

      {message.text && (
        <p className={`mb-4 ${message.ok ? "text-green-700" : "text-red-600"}`}>
          {message.text}
        </p>
      )}

      {isAdmin && (
        <form
          onSubmit={handleAdjust}
          className="bg-white p-6 rounded shadow mb-6 grid grid-cols-4 gap-4"
        >
          <select
            name="product_id"
            value={adjust.product_id}
            onChange={handleAdjustChange}
            className="border rounded px-3 py-2"
            required
          >
            <option value="">Adjust stock for...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (now: {p.quantity})
              </option>
            ))}
          </select>
          <input
            name="new_quantity"
            type="number"
            min="0"
            placeholder="Correct quantity"
            value={adjust.new_quantity}
            onChange={handleAdjustChange}
            className="border rounded px-3 py-2"
            required
          />
          <input
            name="reason"
            placeholder="Reason (e.g. physical count)"
            value={adjust.reason}
            onChange={handleAdjustChange}
            className="border rounded px-3 py-2"
            required
          />
          <button className="bg-blue-600 text-white rounded hover:bg-blue-700">
            Adjust Stock
          </button>
        </form>
      )}

      <div className="flex gap-4 mb-4">
        <select
          name="product_id"
          value={filters.product_id}
          onChange={handleFilter}
          className="border rounded px-3 py-2 bg-white"
        >
          <option value="">All products</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          name="type"
          value={filters.type}
          onChange={handleFilter}
          className="border rounded px-3 py-2 bg-white"
        >
          <option value="">All types</option>
          <option value="OPENING">Opening</option>
          <option value="PURCHASE">Purchase</option>
          <option value="SALE">Sale</option>
          <option value="ADJUSTMENT">Adjustment</option>
        </select>
      </div>

      <div className="bg-white rounded shadow overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="p-3">Date</th>
              <th className="p-3">Product</th>
              <th className="p-3">Type</th>
              <th className="p-3">Change</th>
              <th className="p-3">Before → After</th>
              <th className="p-3">Reason</th>
              <th className="p-3">By</th>
            </tr>
          </thead>
          <tbody>
            {movements.length === 0 && (
              <tr>
                <td colSpan="7" className="p-4 text-center text-gray-500">
                  No stock movements yet
                </td>
              </tr>
            )}
            {movements.map((m) => (
              <tr key={m.id} className="border-b">
                <td className="p-3">{new Date(m.created_at).toLocaleString()}</td>
                <td className="p-3">{m.product_name}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-1 rounded text-xs font-medium ${
                      TYPE_STYLES[m.movement_type] || ""
                    }`}
                  >
                    {m.movement_type}
                  </span>
                </td>
                <td
                  className={`p-3 font-semibold ${
                    m.quantity_change > 0 ? "text-green-700" : "text-red-600"
                  }`}
                >
                  {m.quantity_change > 0 ? "+" : ""}
                  {m.quantity_change}
                </td>
                <td className="p-3">
                  {m.quantity_before} → {m.quantity_after}
                </td>
                <td className="p-3 text-gray-600">{m.reason || "-"}</td>
                <td className="p-3 text-gray-600">{m.user_name || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
