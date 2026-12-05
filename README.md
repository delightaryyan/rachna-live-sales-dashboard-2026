# Delight Sales Data Dashboard

A private Google Sheets powered sales dashboard using Node.js, Express, plain HTML/CSS/JavaScript, Chart.js, and the read-only Google Sheets API.

Dashboard tables provide section-level downloads as Excel-compatible CSV files. Admin users can review rows with missing values, zeros, or cancellation markers in the data-quality table.

## Security and Google credentials

1. Download the service-account JSON from Google Cloud Console.
2. Place it at **`backend/credentials.json`**. The backend reads this file only. It is excluded by `.gitignore`; never put it in `frontend/` or paste its contents into chat.
3. Copy `.env.example` to `.env`. The default `GOOGLE_APPLICATION_CREDENTIALS=./backend/credentials.json` works from the project root. Keep `.env` private.
4. Keep the spreadsheet private and retain Viewer access for the service account. The app requests the `spreadsheets.readonly` scope and never writes to the spreadsheet.

The spreadsheet ID is already configured for `1rXK58KRtK3zZL2DSSNnoBZKqB0pB8ku8ANcFb0yEjv8`. Optional settings in `.env` let you select a worksheet (`SHEET_NAME`), pin a 1-based header row (`HEADER_ROW`), and choose `DATE_ORDER=DMY` or `MDY` for ambiguous dates.

## Run locally

```sh
npm install
npm start
```

Open <http://localhost:3000>. Use `npm run dev` for Node's watch mode. The app refreshes the sheet at load, on demand, and every five minutes.

## Data mapping and accuracy

The backend reads worksheet tabs and searches the first 30 rows for recognized column labels. It chooses the strongest header match and returns the exact mapped headers in the browser console. Common labels for invoice, date, customer, state, city, salesperson, distributor, product, category, quantity, revenue, and month are supported. Revenue and product are required for analytics; optional missing fields are reported instead of invented. Expand `FIELD_ALIASES` in `backend/services/sheetsService.js` to map your sheet's exact labels after the first authenticated inspection.

Sidebar focus lists are read from tabs named **Focus State**, **Focus Category**, and **Focus Distributor**. The first two accept `Focus State`/`State` and `Focus Category`/`Category` column headers. The distributor tab accepts `Existing Distributor` and `Target Distributor` columns. Distributor filters match the sales-row distributor field, falling back to customer when no distributor column exists. If `SHEET_NAME` is configured, these focus tabs are still loaded alongside the selected sales tab.

Values are parsed into numbers without currency/group separators; dates support ISO values, Google Sheets serial dates, and DMY/MDY strings. Rows with missing values remain visible and are reported. Exact duplicate row fingerprints are counted for review but are not removed; source data is never modified. The dashboard totals only valid numeric values, lists rows with missing values, and shows data quality notes.

Header and sidebar focus filters update KPIs and charts. Transaction search and date sorting operate on the selected records; the transaction table scrolls through its rows. INR uses Indian number grouping. Chart.js and web fonts load from their public CDNs, while all spreadsheet access and credentials stay on the backend.

## API

- `GET /api/health` — process health.
- `GET /api/sales` — normalized sales rows, detected worksheet/header mapping, data quality notes, and fetch timestamp. Credentials and raw key material are never returned.
