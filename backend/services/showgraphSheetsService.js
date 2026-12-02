const fs = require('node:fs');
const { google } = require('googleapis');
const settings = require('../config/showgraphSettings');

const FIELD_ALIASES = {
  invoiceNo: ['invoice', 'invoice no', 'invoice number', 'invoice #', 'bill no', 'bill number', 'voucher no', 'document no', 'order id'],
  date: ['date', 'invoice date', 'bill date', 'document date', 'transaction date', 'order date'],
  year: ['year', 'sales year', 'financial year', 'fiscal year'],
  customer: ['customer', 'customer name', 'party name', 'client', 'buyer', 'account name'],
  state: ['state', 'customer state', 'ship state', 'region'],
  city: ['city', 'customer city', 'ship city', 'town'],
  distributor: ['distributor', 'distributor name', 'dealer', 'dealer name', 'channel partner'],
  salesperson: ['salesperson', 'sales person', 'sales executive', 'employee', 'executive', 'agent'],
  product: ['product', 'product name', 'brand / product', 'brand/product', 'item', 'item name', 'description', 'sku name'],
  focusedProduct: ['focused product', 'focused products', 'focusedproduct', 'focusedproducts', 'focus product', 'focused product name', 'focused product names', 'focus product name'],
  focusedCustomer: ['focused customer', 'focused customers', 'focusedcustomer', 'focusedcustomers', 'focus customer', 'focus customers', 'focused customer name', 'focused customer names'],
  focusedState: ['focus state', 'focused state', 'focus states', 'focused states', 'focusstate', 'focusedstate'],
  focusedCategory: ['focus category', 'focused category', 'focus categories', 'focused categories', 'focuscategory', 'focusedcategory'],
  existingDistributor: ['existing distributor', 'existing distributors', 'existing distributor name', 'current distributor', 'exiting distributor', 'exiting distributors', 'existing', 'exiting'],
  targetDistributor: ['target distributor', 'target distributors', 'target distributor name', 'target'],
  category: ['category', 'category name', 'product category', 'group', 'item group', 'brand'],
  quantity: ['quantity', 'qty', 'sales quantity', 'units', 'no of pieces', 'pcs'],
  revenue: ['total value', 'sales', 'sales value', 'net sales', 'net amount', 'amount', 'revenue', 'invoice value', 'total amount', 'grand total'],
  month: ['month', 'sales month', 'period']
};

function normalizeHeader(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function findHeader(rows) {
  const start = settings.headerRow ? settings.headerRow - 1 : 0;
  const limit = settings.headerRow ? settings.headerRow : Math.min(rows.length, 30);
  let best = null;
  for (let i = start; i < limit; i += 1) {
    const normalized = rows[i].map(normalizeHeader);
    const columns = {};
    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      const aliasSet = new Set(aliases.map(normalizeHeader));
      const index = normalized.findIndex((header) => aliasSet.has(header));
      if (index >= 0) columns[field] = index;
    }
    const score = Object.keys(columns).length;
    if (!best || score > best.score) best = { index: i, columns, score, headers: rows[i] };
    if (settings.headerRow && i === settings.headerRow - 1) break;
  }
  return best;
}

function parseNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const text = String(value ?? '').trim();
  if (!text || /^[-–—]$/.test(text)) return null;
  const negative = /^\(.*\)$/.test(text);
  const cleaned = text.replace(/[₹$€£,\s()]/g, '').replace(/[^\d.+-]/g, '');
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return negative ? -Math.abs(parsed) : parsed;
}

function parseDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && value > 0) {
    const date = new Date(Date.UTC(1899, 11, 30) + value * 86400000);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
  }
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const local = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (local) {
    const first = Number(local[1]); const second = Number(local[2]);
    const year = Number(local[3]) < 100 ? 2000 + Number(local[3]) : Number(local[3]);
    return settings.dateOrder === 'MDY'
      ? validDate(year, first, second)
      : validDate(year, second, first);
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function validDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function displayMonth(value, date) {
  if (date) return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  return value !== null && value !== undefined ? String(value).trim() : '';
}

function readField(row, columns, field) {
  return columns[field] === undefined ? '' : (row[columns[field]] ?? '');
}

function collectColumnValues(rows, header, column, values) {
  if (column === undefined) return;
  for (const row of rows.slice(header.index + 1)) {
    const value = String(row[column] ?? '').trim();
    if (value) values.add(value);
  }
}

function mapRows(rows, header) {
  const records = [];
  const issues = { skippedBlankRows: 0, missingDates: 0, missingRevenue: 0, missingQuantity: 0, missingProducts: 0 };
  for (const row of rows.slice(header.index + 1)) {
    if (!row.some((cell) => String(cell ?? '').trim())) { issues.skippedBlankRows += 1; continue; }
    const date = parseDate(readField(row, header.columns, 'date'));
    const explicitYear = String(readField(row, header.columns, 'year')).trim();
    const revenue = parseNumber(readField(row, header.columns, 'revenue'));
    const quantity = parseNumber(readField(row, header.columns, 'quantity'));
    const product = String(readField(row, header.columns, 'product')).trim();
    const dataQualityFlags = [];
    if (revenue === null) dataQualityFlags.push(`Revenue: ${String(readField(row, header.columns, 'revenue')).trim() || 'Missing'}`);
    else if (revenue === 0) dataQualityFlags.push('Revenue: 0');
    if (quantity === null) dataQualityFlags.push(`Quantity: ${String(readField(row, header.columns, 'quantity')).trim() || 'Missing'}`);
    else if (quantity === 0) dataQualityFlags.push('Quantity: 0');
    for (const cell of row) {
      const marker = String(cell ?? '').trim();
      if (/^(?:n\/?a|not available|cancel(?:led|ed)?)$/i.test(marker)) dataQualityFlags.push(`Source value: ${marker}`);
    }
    if (!date) issues.missingDates += 1;
    if (revenue === null) issues.missingRevenue += 1;
    if (quantity === null) issues.missingQuantity += 1;
    if (!product) issues.missingProducts += 1;
    records.push({
      invoiceNo: String(readField(row, header.columns, 'invoiceNo')).trim(),
      date,
      year: explicitYear || date?.slice(0, 4) || String(readField(row, header.columns, 'month')).match(/\b\d{4}\b/)?.[0] || '',
      month: displayMonth(readField(row, header.columns, 'month'), date),
      customer: String(readField(row, header.columns, 'customer')).trim(),
      state: String(readField(row, header.columns, 'state')).trim(),
      city: String(readField(row, header.columns, 'city')).trim(),
      distributor: String(readField(row, header.columns, 'distributor')).trim(),
      salesperson: String(readField(row, header.columns, 'salesperson')).trim(),
      product,
      category: String(readField(row, header.columns, 'category')).trim(),
      quantity,
      revenue,
      dataQualityFlags: [...new Set(dataQualityFlags)],
      sourceRow: header.index + records.length + 2
    });
  }
  const fingerprintCounts = new Map();
  for (const row of rows.slice(header.index + 1)) {
    if (!row.some((cell) => String(cell ?? '').trim())) continue;
    const key = JSON.stringify(row.map((cell) => cell ?? ''));
    fingerprintCounts.set(key, (fingerprintCounts.get(key) || 0) + 1);
  }
  const duplicateRows = [...fingerprintCounts.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0);
  return { records, issues: { ...issues, exactDuplicateRows: duplicateRows } };
}

async function createSheetsClient() {
  if (!fs.existsSync(settings.credentialFile)) {
    const error = new Error(`Service-account JSON not found at ${settings.credentialFile}. Place the downloaded file at backend/credentials.json or set GOOGLE_APPLICATION_CREDENTIALS in .env.`);
    error.statusCode = 503;
    throw error;
  }
  const credentials = JSON.parse(fs.readFileSync(settings.credentialFile, 'utf8'));
  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    keyId: credentials.private_key_id,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly']
  });
  return google.sheets({ version: 'v4', auth });
}

async function fetchSalesData() {
  const sheets = await createSheetsClient();
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId: settings.spreadsheetId,
    fields: 'properties(title),sheets(properties(title,index))'
  });
  const availableTabs = (metadata.data.sheets || []).map((sheet) => sheet.properties.title);
  const tabs = availableTabs;
  if (!tabs.length) throw new Error('The spreadsheet has no worksheet tabs.');
  const candidates = [];
  const focusedProducts = new Set();
  const focusedCustomers = new Set();
  const focusedStates = new Set();
  const focusedCategories = new Set();
  const focusedExistingDistributors = new Set();
  const focusedTargetDistributors = new Set();
  for (const tab of tabs) {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: settings.spreadsheetId,
      range: `'${tab.replace(/'/g, "''")}'!A1:ZZ`,
      valueRenderOption: 'UNFORMATTED_VALUE',
      dateTimeRenderOption: 'SERIAL_NUMBER'
    });
    const rows = response.data.values || [];
    const header = findHeader(rows);
    if (header) {
      if (!settings.sheetName || tab === settings.sheetName) candidates.push({ tab, rows, header });
      const tabKey = tab.toLocaleLowerCase('en-IN').replace(/\s+/g, '');
      const productColumn = header.columns.focusedProduct ?? (tabKey.includes('sheet2') ? header.columns.product : undefined);
      const customerTab = /(?:focused|focus)customers?/.test(tabKey) || tabKey.includes('sheet3');
      const customerColumn = header.columns.focusedCustomer ?? (customerTab ? header.columns.customer : undefined);
      const focusListTab = /^focus(?:ed)?/.test(tabKey);
      const stateColumn = header.columns.focusedState ?? (focusListTab ? header.columns.state : undefined);
      const categoryColumn = header.columns.focusedCategory ?? (focusListTab ? header.columns.category : undefined);
      const distributorTab = /^focus(?:ed)?distributors?/.test(tabKey);
      const existingDistributorColumn = header.columns.existingDistributor ?? (distributorTab ? header.columns.distributor : undefined);
      collectColumnValues(rows, header, stateColumn, focusedStates);
      collectColumnValues(rows, header, categoryColumn, focusedCategories);
      collectColumnValues(rows, header, existingDistributorColumn, focusedExistingDistributors);
      collectColumnValues(rows, header, header.columns.targetDistributor, focusedTargetDistributors);
      if (productColumn !== undefined) {
        for (const row of rows.slice(header.index + 1)) {
          const name = String(row[productColumn] ?? '').trim();
          if (name) focusedProducts.add(name);
        }
      }
      if (customerColumn !== undefined) {
        for (const row of rows.slice(header.index + 1)) {
          const name = String(row[customerColumn] ?? '').trim();
          if (name) focusedCustomers.add(name);
        }
      }
    }
  }
  candidates.sort((a, b) => b.header.score - a.header.score);
  const selected = candidates[0];
  if (!selected || selected.header.columns.revenue === undefined || selected.header.columns.product === undefined) {
    const possibilities = candidates.map(({ tab, header }) => `${tab}: ${header.headers.join(' | ')}`).join('\n');
    const error = new Error(`Could not identify a worksheet with sales amount and product columns. Available tabs: ${availableTabs.join(', ') || 'none'}. Headers found:\n${possibilities || 'none'}`);
    error.statusCode = 422;
    throw error;
  }
  const { records, issues } = mapRows(selected.rows, selected.header);
  const mappedHeaders = Object.fromEntries(Object.entries(selected.header.columns).map(([field, index]) => [field, selected.header.headers[index]]));
  return {
    spreadsheetTitle: metadata.data.properties?.title || '',
    worksheet: selected.tab,
    headers: selected.header.headers,
    mappedHeaders,
    missingFields: ['invoiceNo', 'date', 'customer', 'state', 'city', 'salesperson', 'quantity'].filter((field) => selected.header.columns[field] === undefined),
    records,
    focusedProducts: [...focusedProducts].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' })),
    focusedCustomers: [...focusedCustomers].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' })),
    focusedStates: [...focusedStates].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' })),
    focusedCategories: [...focusedCategories].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' })),
    focusedExistingDistributors: [...focusedExistingDistributors].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' })),
    focusedTargetDistributors: [...focusedTargetDistributors].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' })),
    issues,
    fetchedAt: new Date().toISOString()
  };
}

module.exports = { fetchSalesData };
