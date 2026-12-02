import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api";
import { listCategories, filterAndSort } from "../utils/productFilters";
import Drawer from "../ui/Drawer";
import { useFeedback } from "../ui/Feedback";
import { EmptyState, Field, PageHeader, SkeletonRows, StatusTag, StockGauge, money } from "../ui/Bits";
import { IconArrowDown, IconArrowUp, IconClose, IconEdit, IconPlus, IconSearch, IconTrash } from "../ui/Icons";

const emptyForm = {
  name: "",
  category: "",
  price: "",
  quantity: 0,
  minimum_stock: "",
  supplier_id: "",
};

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("user")) || {};
  } catch {
    return {};
  }
}

export default function Products() {
  const isAdmin = readUser().role === "admin";
  const { toast, confirm } = useFeedback();
  const [params] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // search / filter / sort (all done in the browser, instantly)
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState(params.get("status") === "restock" ? "restock" : "");
  const [sort, setSort] = useState({ key: "", dir: "asc" });
  const searchRef = useRef(null);

  async function loadData() {
    try {
      const [p, s] = await Promise.all([api.get("/products"), api.get("/suppliers")]);
      setProducts(p.data);
      setSuppliers(s.data);
      setLoadError("");
    } catch {
      setLoadError("Could not load products. Check that the server is running.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Press "/" anywhere on the page to jump to the search box.
  useEffect(() => {
    function onKey(e) {
      const tag = document.activeElement?.tagName;
      if (e.key === "/" && !["INPUT", "SELECT", "TEXTAREA"].includes(tag)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function openAdd() {
    setForm(emptyForm);
    setEditingId(null);
    setFormError("");
    setShowForm(true);
  }

  function openEdit(p) {
    setForm({
      name: p.name,
      category: p.category || "",
      price: p.price,
      quantity: p.quantity,
      minimum_stock: p.minimum_stock,
      supplier_id: p.supplier_id || "",
    });
    setEditingId(p.id);
    setFormError("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      if (editingId) {
        await api.put(`/products/${editingId}`, form);
        toast.ok(`Saved changes to ${form.name}`);
      } else {
        await api.post("/products", form);
        toast.ok(`Added ${form.name}`);
      }
      closeForm();
      setForm(emptyForm);
      loadData();
    } catch (err) {
      setFormError(err.response?.data?.message || "Could not save the product.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(p) {
    const ok = await confirm({
      title: `Delete ${p.name}?`,
      body: "This removes the product from your list. Its past purchases and sales stay in History.",
      confirmLabel: "Delete product",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/products/${p.id}`);
      toast.ok(`Deleted ${p.name}`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not delete the product.");
    }
  }

  const visible = filterAndSort(products, {
    search,
    category: categoryFilter,
    status: statusFilter,
    sortKey: sort.key,
    sortDir: sort.dir,
  });
  const filtersActive = search.trim() !== "" || categoryFilter !== "" || statusFilter !== "";

  function clearFilters() {
    setSearch("");
    setCategoryFilter("");
    setStatusFilter("");
  }

  // click a heading: first click sorts ascending, second descending, third clears the sort
  function toggleSort(key) {
    setSort((s) => {
      if (s.key !== key) return { key, dir: "asc" };
      if (s.dir === "asc") return { key, dir: "desc" };
      return { key: "", dir: "asc" };
    });
  }

  function sortTh(label, key, numeric) {
    const active = sort.key === key;
    return (
      <th
        className={`sortable${active ? " sorted" : ""}${numeric ? " num" : ""}`}
        onClick={() => toggleSort(key)}
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          {label}
          {active && (sort.dir === "asc" ? <IconArrowUp size={14} /> : <IconArrowDown size={14} />)}
        </span>
      </th>
    );
  }

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Everything you keep in stock, with its minimum level."
        actions={
          isAdmin && (
            <button className="btn btn-primary" onClick={openAdd}>
              <IconPlus size={16} /> Add product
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
        <div className="search">
          <IconSearch size={16} />
          <input
            ref={searchRef}
            className="field"
            type="search"
            placeholder="Search name, category or supplier"
            aria-label="Search products"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {!search && <span className="kbd">/</span>}
        </div>
        <select
          className="field"
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="">All categories</option>
          {listCategories(products).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          className="field"
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="restock">Needs restocking</option>
          <option value="Available">Available</option>
          <option value="Low Stock">Low stock</option>
          <option value="Out of Stock">Out of stock</option>
        </select>
        {filtersActive && (
          <button className="btn btn-sm btn-ghost" onClick={clearFilters}>
            <IconClose size={14} /> Clear filters
          </button>
        )}
        <span className="spacer">
          {visible.length} of {products.length} products
        </span>
      </div>

      <div className="panel">
        {loading ? (
          <SkeletonRows rows={6} cols={5} />
        ) : visible.length === 0 ? (
          products.length === 0 ? (
            <EmptyState
              title="No products yet"
              actions={
                isAdmin && (
                  <>
                    <button className="btn btn-primary" onClick={openAdd}>
                      <IconPlus size={16} /> Add product
                    </button>
                    <a className="btn" href="/import-export">
                      Import from Excel
                    </a>
                  </>
                )
              }
            >
              Add your first product, or import the sheet you already have.
            </EmptyState>
          ) : (
            <EmptyState
              title="No products match"
              actions={
                <button className="btn" onClick={clearFilters}>
                  Clear filters
                </button>
              }
            >
              Try a different search or remove a filter.
            </EmptyState>
          )
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {sortTh("Name", "name")}
                  {sortTh("Category", "category")}
                  {sortTh("Price", "price", true)}
                  {sortTh("Stock", "quantity")}
                  <th>Supplier</th>
                  <th>Status</th>
                  {isAdmin && <th aria-label="Actions" />}
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td>{p.category || "-"}</td>
                    <td className="num">{money(p.price)}</td>
                    <td>
                      <div className="cell-stock">
                        <span>
                          <b>{p.quantity}</b> <span className="cell-sub">min {p.minimum_stock}</span>
                        </span>
                        <StockGauge quantity={p.quantity} minimum={p.minimum_stock} status={p.status} />
                      </div>
                    </td>
                    <td>{p.supplier_name || "-"}</td>
                    <td>
                      <StatusTag status={p.status} />
                    </td>
                    {isAdmin && (
                      <td>
                        <div className="row-actions">
                          <button className="icon-btn" aria-label={`Edit ${p.name}`} title="Edit" onClick={() => openEdit(p)}>
                            <IconEdit />
                          </button>
                          <button
                            className="icon-btn danger"
                            aria-label={`Delete ${p.name}`}
                            title="Delete"
                            onClick={() => handleDelete(p)}
                          >
                            <IconTrash />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <Drawer
          title={editingId ? "Edit product" : "Add product"}
          onClose={closeForm}
          footer={
            <>
              <button type="button" className="btn" onClick={closeForm}>
                Cancel
              </button>
              <button type="submit" form="product-form" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save changes" : "Add product"}
              </button>
            </>
          }
        >
          <form id="product-form" className="drawer-body" onSubmit={handleSubmit}>
            {formError && (
              <div className="form-error" role="alert">
                {formError}
              </div>
            )}
            <Field label="Product name">
              <input className="field" name="name" value={form.name} onChange={handleChange} required />
            </Field>
            <Field label="Category">
              <input
                className="field"
                name="category"
                list="category-options"
                value={form.category}
                onChange={handleChange}
              />
              <datalist id="category-options">
                {listCategories(products).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <div className="form-grid">
              <Field label="Price (INR)">
                <input
                  className="field"
                  name="price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.price}
                  onChange={handleChange}
                  required
                />
              </Field>
              <Field label="Minimum stock" hint="Alert when stock reaches this">
                <input
                  className="field"
                  name="minimum_stock"
                  type="number"
                  min="0"
                  value={form.minimum_stock}
                  onChange={handleChange}
                  required
                />
              </Field>
            </div>
            {!editingId && (
              <Field label="Starting quantity" hint="Recorded in History as the opening balance">
                <input
                  className="field"
                  name="quantity"
                  type="number"
                  min="0"
                  value={form.quantity}
                  onChange={handleChange}
                />
              </Field>
            )}
            <Field label="Supplier">
              <select className="field" name="supplier_id" value={form.supplier_id} onChange={handleChange}>
                <option value="">No supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          </form>
        </Drawer>
      )}
    </>
  );
}
