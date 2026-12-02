// Search, filter and sort for the Products table. Pure functions so they can be unit tested.

export function categoryOf(p) {
  return (p.category || "").trim() || "Uncategorized";
}

export function listCategories(products) {
  return [...new Set(products.map(categoryOf))].sort((a, b) => a.localeCompare(b));
}

const SORTERS = {
  name: (a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: "base" }),
  category: (a, b) => categoryOf(a).localeCompare(categoryOf(b), undefined, { sensitivity: "base" }),
  price: (a, b) => Number(a.price) - Number(b.price),
  quantity: (a, b) => Number(a.quantity) - Number(b.quantity),
};

/**
 * @param filters { search, category, status, sortKey, sortDir }  (empty string = no filter)
 *   search matches name, category or supplier, ignoring case
 */
export function filterAndSort(products, { search = "", category = "", status = "", sortKey = "", sortDir = "asc" }) {
  const q = search.trim().toLowerCase();

  const rows = products.filter((p) => {
    if (category && categoryOf(p) !== category) return false;
    // "restock" is a shortcut for anything that is not fully available
    if (status === "restock") {
      if (p.status === "Available") return false;
    } else if (status && p.status !== status) return false;
    if (q) {
      const haystack = `${p.name} ${p.category || ""} ${p.supplier_name || ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (SORTERS[sortKey]) {
    const direction = sortDir === "desc" ? -1 : 1;
    rows.sort((a, b) => direction * SORTERS[sortKey](a, b));
  }
  return rows;
}
