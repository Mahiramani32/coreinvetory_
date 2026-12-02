import { useState } from "react";
import * as XLSX from "xlsx";
import api from "../api";
import { normalizeRows, FIELD_LABELS } from "../utils/importMapping";
import { useFeedback } from "../ui/Feedback";
import { PageHeader } from "../ui/Bits";
import { IconDownload, IconUpload } from "../ui/Icons";

const STATUS_TAG = { ok: "tag-ok", skip: "tag-low", error: "tag-out" };
const STATUS_LABELS = { ok: "Will import", skip: "Skipped", error: "Error" };

function today() {
  return new Date().toISOString().slice(0, 10);
}

function downloadSheet(rows, sheetName, filename) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename);
}

export default function ImportExport() {
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem("user"));
  } catch {
    user = null;
  }
  const isAdmin = user?.role === "admin";
  const { toast, confirm } = useFeedback();
  const [dragging, setDragging] = useState(false);

  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState(null); // output of normalizeRows
  const [preview, setPreview] = useState(null); // response of dry run
  const [busy, setBusy] = useState(false);

  function fail(text) {
    toast.error(text);
  }

  function reset() {
    setFileName("");
    setParsed(null);
    setPreview(null);
  }

  // ---------- Import ----------
  function handleFile(e) {
    const file = e.target.files[0];
    e.target.value = ""; // allow choosing the same file again
    if (file) processFile(file);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && isAdmin) processFile(file);
  }

  async function processFile(file) {
    reset();
    setBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: true });

      if (rawRows.length === 0) {
        fail("The file has no data rows. Row 1 must be the column headings");
        return;
      }

      const result = normalizeRows(rawRows);
      setFileName(file.name);
      setParsed(result);

      if (result.missingRequired.length > 0) {
        fail(
          `Could not find the required column(s): ${result.missingRequired
            .map((f) => FIELD_LABELS[f])
            .join(", ")}. Download the template to see the expected headings`
        );
        return;
      }
      if (result.rows.length === 0) {
        fail("All rows in the file are blank");
        return;
      }

      const res = await api.post("/import/products", { rows: result.rows, dry_run: true });
      setPreview(res.data);
    } catch (err) {
      fail(err.response?.data?.message || err.response?.data?.error || "Could not read this file");
    } finally {
      setBusy(false);
    }
  }

  async function confirmImport() {
    const n = summary.toImport;
    const ok = await confirm({
      title: `Import ${n} product${n === 1 ? "" : "s"}?`,
      body: "Everything is saved together. If anything fails, nothing is saved.",
      confirmLabel: "Import",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await api.post("/import/products", { rows: parsed.rows, dry_run: false });
      toast.ok(res.data.message || "Import complete");
      reset();
    } catch (err) {
      fail(err.response?.data?.message || err.response?.data?.error || "Import failed. Nothing was saved");
    } finally {
      setBusy(false);
    }
  }

  function downloadTemplate() {
    downloadSheet(
      [
        {
          Name: "Wireless Mouse",
          Category: "Electronics",
          Price: 799,
          Quantity: 25,
          "Minimum Stock": 5,
          Supplier: "Your supplier name",
        },
      ],
      "Products",
      "coreninventory-import-template.xlsx"
    );
  }

  // ---------- Export ----------
  async function exportData(kind) {
    try {
      if (kind === "products") {
        const res = await api.get("/products");
        downloadSheet(
          res.data.map((p) => ({
            Name: p.name,
            Category: p.category || "",
            Price: Number(p.price),
            Quantity: p.quantity,
            "Minimum Stock": p.minimum_stock,
            Supplier: p.supplier_name || "",
            Status: p.status,
            "Stock Value": Number(p.price) * p.quantity,
          })),
          "Products",
          `products-${today()}.xlsx`
        );
        toast.ok("Products exported");
      } else if (kind === "sales") {
        const res = await api.get("/sales");
        downloadSheet(
          res.data.map((s) => ({
            Date: new Date(s.sale_date).toLocaleString(),
            Product: s.product_name,
            Quantity: s.quantity,
            "Unit Price": Number(s.price),
            Total: Number(s.price) * s.quantity,
          })),
          "Sales",
          `sales-${today()}.xlsx`
        );
      } else if (kind === "purchases") {
        const res = await api.get("/purchases");
        downloadSheet(
          res.data.map((p) => ({
            Date: new Date(p.purchase_date).toLocaleString(),
            Product: p.product_name,
            Supplier: p.supplier_name || "",
            Quantity: p.quantity,
          })),
          "Purchases",
          `purchases-${today()}.xlsx`
        );
      } else if (kind === "history") {
        const res = await api.get("/movements", { params: { limit: 500 } });
        downloadSheet(
          res.data.map((m) => ({
            Date: new Date(m.created_at).toLocaleString(),
            Product: m.product_name,
            Type: m.movement_type,
            Change: m.quantity_change,
            Before: m.quantity_before,
            After: m.quantity_after,
            Reason: m.reason || "",
            By: m.user_name || "",
          })),
          "Stock History",
          `stock-history-${today()}.xlsx`
        );
      }
    } catch (err) {
      fail("Could not export. Please try again");
    }
  }

  const rowsByIndex = parsed ? parsed.rows : [];
  const summary = preview?.summary;

  const exports = [
    ["products", "Products"],
    ["sales", "Sales"],
    ["purchases", "Purchases"],
    ["history", "Stock history (latest 500)"],
  ];

  return (
    <>
      <PageHeader title="Import and export" subtitle="Move data between CoreInventory and Excel." />

      <div className="stack">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Export to Excel</h2>
              <div className="panel-sub">Download your data as an .xlsx file.</div>
            </div>
          </div>
          <div className="panel-body" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {exports.map(([kind, label]) => (
              <button key={kind} className="btn" onClick={() => exportData(kind)}>
                <IconDownload size={16} /> {label}
              </button>
            ))}
          </div>
        </section>

        {isAdmin ? (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Import products</h2>
                <div className="panel-sub">
                  Excel or CSV. Columns can be in any order and named naturally, such as "Qty" or "Product Name".
                  Nothing is saved until you confirm the preview. Products that already exist are skipped.
                </div>
              </div>
              <button className="btn btn-sm" onClick={downloadTemplate}>
                <IconDownload size={14} /> Template
              </button>
            </div>

            <div className="panel-body" style={{ display: "grid", gap: 16 }}>
              <label
                className={`dropzone${dragging ? " is-over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                style={{ cursor: busy ? "progress" : "pointer" }}
              >
                <IconUpload size={26} />
                <span className="dropzone-title">{busy ? "Reading file..." : "Drop a file here or click to choose"}</span>
                <span className="hint">{fileName || ".xlsx, .xls or .csv. Row 1 must be the column headings."}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFile}
                  disabled={busy}
                  style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
                />
              </label>

              {parsed && parsed.missingRequired.length === 0 && (
                <div className="hint" style={{ display: "grid", gap: 4 }}>
                  <span>
                    <b style={{ color: "var(--dust)", fontWeight: 600 }}>Columns matched:</b>{" "}
                    {Object.entries(parsed.mapping)
                      .map(([field, header]) => `${header} as ${FIELD_LABELS[field]}`)
                      .join(", ")}
                  </span>
                  {parsed.unmapped.length > 0 && (
                    <span style={{ color: "var(--low)" }}>Ignored columns: {parsed.unmapped.join(", ")}</span>
                  )}
                  {parsed.skippedBlank > 0 && <span>Blank rows ignored: {parsed.skippedBlank}</span>}
                </div>
              )}

              {summary && (
                <>
                  <div className="tally">
                    <span style={{ color: "var(--ok)" }}>{summary.toImport} will be imported</span>
                    <span style={{ color: "var(--low)" }}>{summary.skipped} skipped</span>
                    <span style={{ color: "var(--out)" }}>{summary.errors} with errors</span>
                  </div>

                  <div className="scroll-box">
                    <table className="table" style={{ fontSize: 15 }}>
                      <thead>
                        <tr>
                          {["Row", "Name", "Category", "Price", "Qty", "Min", "Supplier", "Result"].map((h) => (
                            <th key={h} style={{ position: "sticky", top: 0, background: "var(--deck)" }}>
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {preview.results.map((r, i) => {
                          const src = rowsByIndex[i] || {};
                          const notes = [...r.messages, ...r.warnings];
                          return (
                            <tr key={i} style={{ verticalAlign: "top" }}>
                              <td className="cell-sub">{r.row}</td>
                              <td>{src.name}</td>
                              <td>{src.category || "-"}</td>
                              <td>{src.price === "" ? "-" : String(src.price)}</td>
                              <td>{src.quantity === "" ? "0" : String(src.quantity)}</td>
                              <td>{src.minimum_stock === "" ? "5" : String(src.minimum_stock)}</td>
                              <td>{src.supplier || "-"}</td>
                              <td>
                                <span className={`tag ${STATUS_TAG[r.status]}`}>{STATUS_LABELS[r.status]}</span>
                                {notes.map((n, k) => (
                                  <div key={k} className="cell-sub" style={{ marginTop: 4 }}>
                                    {n}
                                  </div>
                                ))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ display: "flex", gap: 10 }}>
                    <button className="btn btn-primary" onClick={confirmImport} disabled={busy || summary.toImport === 0}>
                      Import {summary.toImport} product{summary.toImport === 1 ? "" : "s"}
                    </button>
                    <button className="btn" onClick={reset}>
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        ) : (
          <div className="panel">
            <div className="empty">
              <div className="empty-title">Admins only</div>
              Only admins can import products. You can still export.
            </div>
          </div>
        )}
      </div>
    </>
  );
}
