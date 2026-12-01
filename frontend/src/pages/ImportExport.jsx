import { useState } from "react";
import * as XLSX from "xlsx";
import api from "../api";
import { normalizeRows, FIELD_LABELS } from "../utils/importMapping";

const STATUS_STYLES = {
  ok: "bg-green-100 text-green-800",
  skip: "bg-yellow-100 text-yellow-800",
  error: "bg-red-100 text-red-800",
};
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
  const user = JSON.parse(localStorage.getItem("user"));
  const isAdmin = user?.role === "admin";

  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState(null); // output of normalizeRows
  const [preview, setPreview] = useState(null); // response of dry run
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: "", ok: true });

  function fail(text) {
    setMessage({ text, ok: false });
  }

  function reset() {
    setFileName("");
    setParsed(null);
    setPreview(null);
  }

  // ---------- Import ----------
  async function handleFile(e) {
    const file = e.target.files[0];
    e.target.value = ""; // allow choosing the same file again
    if (!file) return;

    reset();
    setMessage({ text: "", ok: true });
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
    setBusy(true);
    try {
      const res = await api.post("/import/products", { rows: parsed.rows, dry_run: false });
      setMessage({ text: res.data.message, ok: true });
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
    setMessage({ text: "", ok: true });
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

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Import / Export</h1>

      {message.text && (
        <p className={`mb-4 ${message.ok ? "text-green-700" : "text-red-600"}`}>{message.text}</p>
      )}

      <div className="bg-white rounded shadow p-6 mb-6">
        <h2 className="font-semibold mb-1">Export to Excel</h2>
        <p className="text-sm text-gray-500 mb-4">Download your data as an .xlsx file.</p>
        <div className="flex flex-wrap gap-3">
          <button onClick={() => exportData("products")} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
            Products
          </button>
          <button onClick={() => exportData("sales")} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
            Sales
          </button>
          <button onClick={() => exportData("purchases")} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
            Purchases
          </button>
          <button onClick={() => exportData("history")} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
            Stock history (latest 500)
          </button>
        </div>
      </div>

      {isAdmin ? (
        <div className="bg-white rounded shadow p-6">
          <h2 className="font-semibold mb-1">Import products from Excel or CSV</h2>
          <p className="text-sm text-gray-500 mb-4">
            Columns can be in any order and named naturally (for example "Qty" or "Product Name"). You will see a
            preview before anything is saved. Products that already exist are skipped.
          </p>

          <div className="flex flex-wrap items-center gap-3 mb-4">
            <label className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 cursor-pointer">
              Choose file
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="hidden" disabled={busy} />
            </label>
            <button onClick={downloadTemplate} className="px-4 py-2 rounded border hover:bg-gray-50">
              Download template
            </button>
            {fileName && <span className="text-sm text-gray-600">{fileName}</span>}
            {busy && <span className="text-sm text-gray-500">Working...</span>}
          </div>

          {parsed && parsed.missingRequired.length === 0 && (
            <div className="text-sm text-gray-600 mb-4">
              <p className="mb-1">
                <span className="font-medium">Columns matched:</span>{" "}
                {Object.entries(parsed.mapping)
                  .map(([field, header]) => `${header} → ${FIELD_LABELS[field]}`)
                  .join(", ")}
              </p>
              {parsed.unmapped.length > 0 && (
                <p className="text-yellow-700">Ignored columns: {parsed.unmapped.join(", ")}</p>
              )}
              {parsed.skippedBlank > 0 && <p>Blank rows ignored: {parsed.skippedBlank}</p>}
            </div>
          )}

          {summary && (
            <>
              <div className="flex flex-wrap gap-4 mb-3 text-sm">
                <span className="text-green-700 font-medium">{summary.toImport} will be imported</span>
                <span className="text-yellow-700 font-medium">{summary.skipped} skipped</span>
                <span className="text-red-600 font-medium">{summary.errors} with errors</span>
              </div>

              <div className="border rounded overflow-auto max-h-96 mb-4">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 border-b sticky top-0">
                    <tr>
                      <th className="p-2">Row</th>
                      <th className="p-2">Name</th>
                      <th className="p-2">Category</th>
                      <th className="p-2">Price</th>
                      <th className="p-2">Qty</th>
                      <th className="p-2">Min</th>
                      <th className="p-2">Supplier</th>
                      <th className="p-2">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.results.map((r, i) => {
                      const src = rowsByIndex[i] || {};
                      const notes = [...r.messages, ...r.warnings];
                      return (
                        <tr key={i} className="border-b align-top">
                          <td className="p-2">{r.row}</td>
                          <td className="p-2">{src.name}</td>
                          <td className="p-2">{src.category || "-"}</td>
                          <td className="p-2">{src.price === "" ? "-" : String(src.price)}</td>
                          <td className="p-2">{src.quantity === "" ? "0" : String(src.quantity)}</td>
                          <td className="p-2">{src.minimum_stock === "" ? "5" : String(src.minimum_stock)}</td>
                          <td className="p-2">{src.supplier || "-"}</td>
                          <td className="p-2">
                            <span className={`px-2 py-1 rounded text-xs font-medium ${STATUS_STYLES[r.status]}`}>
                              {STATUS_LABELS[r.status]}
                            </span>
                            {notes.map((n, k) => (
                              <p key={k} className="text-xs text-gray-600 mt-1">
                                {n}
                              </p>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={confirmImport}
                  disabled={busy || summary.toImport === 0}
                  className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  Import {summary.toImport} product{summary.toImport === 1 ? "" : "s"}
                </button>
                <button onClick={reset} className="px-4 py-2 rounded border hover:bg-gray-50">
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <p className="text-gray-500">Only admins can import products.</p>
      )}
    </div>
  );
}
