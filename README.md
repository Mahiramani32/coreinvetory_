# CoreInventory

A web-based inventory management system built to replace manual Excel stock tracking. It records every stock change, shows live analytics on a dashboard, and can import an existing Excel sheet in one step.

**Stack:** React 19 · Vite · Tailwind CSS · Recharts · Node.js · Express 5 · MySQL · JWT authentication

<!-- Add 3-4 screenshots in docs/screenshots/ and uncomment:
![Dashboard](docs/screenshots/dashboard.png)
![Products](docs/screenshots/products.png)
![Stock history](docs/screenshots/history.png)
![Import preview](docs/screenshots/import.png)
-->

## Features

- **Dashboard:** summary cards, stock by category (click a bar to filter the table), purchases vs sales over 7/30/90 days, top sellers, stock value, and a restocking list.
- **Products, suppliers, purchases, sales:** full management screens. Products can be searched, filtered by category and status, and sorted.
- **Stock ledger:** every change to stock (purchase, sale, opening balance, manual adjustment) is stored as an append-only row with the quantity before and after, the reason, and who did it. The History page shows the full timeline per product.
- **Stock adjustments:** admins can correct a quantity after a physical count. A reason is mandatory and the correction goes into the ledger.
- **Excel / CSV import:** upload an existing sheet. Columns can be in any order and named naturally ("Qty", "Product Name", "Rate (INR)"). A preview marks each row as import, skip or error before anything is saved.
- **Excel export:** products, sales, purchases and stock history as `.xlsx`.
- **Roles:** `admin` can edit products and suppliers, adjust stock and import. `staff` can record purchases and sales and view everything else.

## Engineering decisions

- **No overselling.** A sale locks the product row (`SELECT ... FOR UPDATE`) inside a database transaction, so two people selling the last item at the same moment cannot both succeed.
- **Append-only ledger.** Stock quantity is never edited directly. It changes only through purchases, sales, imports or adjustments, and each change writes its ledger row in the same transaction, so the history can never disagree with the stock.
- **All-or-nothing import.** The server re-validates every row (never trusting the browser), skips duplicates, and saves valid rows in one transaction. If anything fails, nothing is saved.
- **Role checks on the server.** Admin-only endpoints are protected by middleware, not just hidden in the interface.

## Architecture

```
React (Vite)  ──axios + JWT──▶  Express API  ──mysql2 pool──▶  MySQL
 pages/ (Dashboard, Products,    routes/ (one file per feature)
 Suppliers, Purchases, Sales,    middleware/auth.js (verifyToken, adminOnly)
 History, Import/Export)         utils/ (ledger, import validation)
```

```
backend/
  server.js            app setup and route registration
  config/db.js         MySQL connection pool
  middleware/auth.js   JWT check and admin-only check
  routes/              auth, products, suppliers, purchases, sales, dashboard, movements, imports
  utils/               ledger.js, importValidation.js
  db/                  schema.sql and migrations/
frontend/
  src/pages/           one file per screen
  src/utils/           importMapping.js, productFilters.js
  src/api.js           axios client that attaches the login token
```

## Run it locally

**Requirements:** Node.js 20+, MySQL 8.

1. **Database.** Create the tables:
   ```
   mysql -u root -p < backend/db/schema.sql
   ```
   Or open `backend/db/schema.sql` in MySQL Workbench and run it. If you already have a database from an earlier version, run `backend/db/migrations/001_stock_movements.sql` on it instead.

2. **Backend.** In the `backend` folder, create a `.env` file:
   ```
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=coreninventory
   JWT_SECRET=a_long_random_string
   ```
   Then:
   ```
   npm install
   node seedAdmin.js
   npm run dev
   ```
   The API runs on `http://localhost:5000`. `seedAdmin.js` creates `admin@example.com` with the password `admin123` for development. Change it before using the app for real.

3. **Frontend.** In a second terminal, in the `frontend` folder:
   ```
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

## API overview

All routes except login and register need an `Authorization: Bearer <token>` header. "Admin" routes return 403 for staff.

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/api/login`, `/api/register` | public | Sign in, create a staff account |
| GET | `/api/me` | user | Current user |
| GET, POST, PUT, DELETE | `/api/products` | read: user, write: admin | Product CRUD |
| POST | `/api/products/:id/adjust` | admin | Correct stock with a reason |
| GET, POST, PUT, DELETE | `/api/suppliers` | read: user, write: admin | Supplier CRUD |
| GET, POST | `/api/purchases` | user | Record stock in |
| GET, POST | `/api/sales` | user | Record stock out |
| GET | `/api/movements` | user | Stock ledger (`product_id`, `type`, `limit`, `offset`) |
| GET | `/api/dashboard`, `/api/dashboard/charts?days=7\|30\|90` | user | Dashboard figures and chart data |
| POST | `/api/import/products` | admin | Validate (`dry_run: true`) or import products |

## Database

`users` · `suppliers` · `products` · `purchases` · `sales` · `stock_movements` (the ledger)

## Roadmap

- Automated tests and CI
- Low-stock email alerts
- Stock-out forecasting from sales history
- Deployment with a public demo link

## Team and contributions

<!-- Write this section yourself, honestly. Example:
This started as a team assignment. My work: the stock ledger and History page, dashboard charts,
Excel import/export, product search and filtering, and this documentation. -->
