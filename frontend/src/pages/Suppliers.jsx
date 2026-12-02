import { useEffect, useState } from "react";
import api from "../api";
import Drawer from "../ui/Drawer";
import { useFeedback } from "../ui/Feedback";
import { EmptyState, Field, PageHeader, SkeletonRows } from "../ui/Bits";
import { IconEdit, IconPlus, IconTrash } from "../ui/Icons";

const emptyForm = { name: "", phone: "", email: "", address: "" };

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("user")) || {};
  } catch {
    return {};
  }
}

export default function Suppliers() {
  const isAdmin = readUser().role === "admin";
  const { toast, confirm } = useFeedback();

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadData() {
    try {
      const res = await api.get("/suppliers");
      setSuppliers(res.data);
      setLoadError("");
    } catch {
      setLoadError("Could not load suppliers. Check that the server is running.");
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

  function openAdd() {
    setForm(emptyForm);
    setEditingId(null);
    setFormError("");
    setShowForm(true);
  }

  function openEdit(s) {
    setForm({ name: s.name, phone: s.phone || "", email: s.email || "", address: s.address || "" });
    setEditingId(s.id);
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
        await api.put(`/suppliers/${editingId}`, form);
        toast.ok(`Saved changes to ${form.name}`);
      } else {
        await api.post("/suppliers", form);
        toast.ok(`Added ${form.name}`);
      }
      closeForm();
      setForm(emptyForm);
      loadData();
    } catch (err) {
      setFormError(err.response?.data?.message || "Could not save the supplier.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s) {
    const ok = await confirm({
      title: `Delete ${s.name}?`,
      body: "Products from this supplier will no longer show a supplier.",
      confirmLabel: "Delete supplier",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/suppliers/${s.id}`);
      toast.ok(`Deleted ${s.name}`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not delete the supplier.");
    }
  }

  return (
    <>
      <PageHeader
        title="Suppliers"
        subtitle="Who you buy from."
        actions={
          isAdmin && (
            <button className="btn btn-primary" onClick={openAdd}>
              <IconPlus size={16} /> Add supplier
            </button>
          )
        }
      />

      {loadError && (
        <div className="form-error" style={{ marginBottom: 16 }}>
          {loadError}
        </div>
      )}

      <div className="panel">
        {loading ? (
          <SkeletonRows rows={4} cols={4} />
        ) : suppliers.length === 0 ? (
          <EmptyState
            title="No suppliers yet"
            actions={
              isAdmin && (
                <button className="btn btn-primary" onClick={openAdd}>
                  <IconPlus size={16} /> Add supplier
                </button>
              )
            }
          >
            Add the people you buy from so each product can show where it comes from.
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Address</th>
                  {isAdmin && <th aria-label="Actions" />}
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>{s.name}</td>
                    <td>{s.phone || "-"}</td>
                    <td>{s.email ? <a href={`mailto:${s.email}`}>{s.email}</a> : "-"}</td>
                    <td>{s.address || "-"}</td>
                    {isAdmin && (
                      <td>
                        <div className="row-actions">
                          <button className="icon-btn" aria-label={`Edit ${s.name}`} title="Edit" onClick={() => openEdit(s)}>
                            <IconEdit />
                          </button>
                          <button
                            className="icon-btn danger"
                            aria-label={`Delete ${s.name}`}
                            title="Delete"
                            onClick={() => handleDelete(s)}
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
          title={editingId ? "Edit supplier" : "Add supplier"}
          onClose={closeForm}
          footer={
            <>
              <button type="button" className="btn" onClick={closeForm}>
                Cancel
              </button>
              <button type="submit" form="supplier-form" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save changes" : "Add supplier"}
              </button>
            </>
          }
        >
          <form id="supplier-form" className="drawer-body" onSubmit={handleSubmit}>
            {formError && (
              <div className="form-error" role="alert">
                {formError}
              </div>
            )}
            <Field label="Supplier name">
              <input className="field" name="name" value={form.name} onChange={handleChange} required />
            </Field>
            <Field label="Phone">
              <input className="field" name="phone" type="tel" value={form.phone} onChange={handleChange} />
            </Field>
            <Field label="Email">
              <input className="field" name="email" type="email" value={form.email} onChange={handleChange} />
            </Field>
            <Field label="Address">
              <input className="field" name="address" value={form.address} onChange={handleChange} />
            </Field>
          </form>
        </Drawer>
      )}
    </>
  );
}
