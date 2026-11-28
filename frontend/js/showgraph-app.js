(() => {
  const $ = (selector) => document.querySelector(selector);
  const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const number = (value) => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
  };
  const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const state = { records: [], page: 1, pageSize: 10, sortDesc: true, search: '', fetchedAt: null };
  const tableToolStates = new WeakMap();
  let toastTimer;

  function ensureTableTools() {
    if (!document.body.classList.contains('dashboard-page')) return;
    document.querySelectorAll('.dashboard-page .table-scroll table').forEach((table, index) => {
      const key = `table-${index}`;
      if (!table.dataset.tableToolKey) table.dataset.tableToolKey = key;
      if (!tableToolStates.has(table)) {
        tableToolStates.set(table, { query: '', nameOrder: 'az', sortColumn: null, ascending: true });
        const controls = document.createElement('div');
        controls.className = 'table-tools';
        controls.dataset.tableTools = key;
        controls.innerHTML = '<label class="table-search-filter">Search / filter<input type="search" data-table-search placeholder="Search rows…"></label><label class="table-name-order">Name order<select data-table-name-order><option value="az">A to Z</option><option value="za">Z to A</option></select></label>';
        table.closest('.table-scroll').before(controls);
      }
      const tableState = tableToolStates.get(table);
      const controls = document.querySelector(`[data-table-tools="${table.dataset.tableToolKey}"]`);
      if (controls) {
        controls.querySelector('[data-table-search]').value = tableState.query;
        controls.querySelector('[data-table-name-order]').value = tableState.nameOrder;
      }
      table.querySelectorAll('thead th').forEach((header) => {
        const label = header.textContent.trim().toLocaleLowerCase('en-IN').replace(/\s+/g, ' ');
        if (/^(total\s+(sales\s+)?(value|revenue)|sales revenue|revenue)$/.test(label)) {
          header.dataset.tableSort = 'revenue';
          header.tabIndex = 0;
          header.title = 'Click to sort ascending or descending';
          header.setAttribute('aria-sort', tableState.sortColumn === header.cellIndex ? (tableState.ascending ? 'ascending' : 'descending') : 'none');
        }
      });
      applyTableTools(table);
    });
  }
  function applyTableTools(table) {
    const tableState = tableToolStates.get(table);
    const body = table.tBodies[0];
    if (!tableState || !body) return;
    const rows = [...body.rows];
    if (tableState.sortColumn !== null) {
      const column = tableState.sortColumn;
      rows.sort((a, b) => {
        const left = Number((a.cells[column]?.textContent || '').replace(/[^\d.-]/g, '')) || 0;
        const right = Number((b.cells[column]?.textContent || '').replace(/[^\d.-]/g, '')) || 0;
        return (left - right) * (tableState.ascending ? 1 : -1);
      });
    } else {
      rows.sort((a, b) => (a.cells[0]?.textContent || '').localeCompare(b.cells[0]?.textContent || '', 'en-IN', { sensitivity: 'base' }) * (tableState.nameOrder === 'az' ? 1 : -1));
    }
    for (const row of rows) {
      row.hidden = !row.textContent.toLocaleLowerCase('en-IN').includes(tableState.query);
      body.append(row);
    }
  }

  function currentRecords() {
    let rows = window.DashboardFilters.apply(state.records);
    if (state.search) {
      const query = state.search.toLocaleLowerCase('en-IN');
      rows = rows.filter((row) => [row.invoiceNo, row.customer, row.product, row.category, row.state, row.city, row.salesperson, row.date].some((value) => String(value || '').toLocaleLowerCase('en-IN').includes(query)));
    }
    return [...rows].sort((a, b) => (a.date || '').localeCompare(b.date || '') * (state.sortDesc ? -1 : 1));
  }
  function updateKpis(rows) {
    const metric = window.DashboardFilters.read().showBy;
    const primaryValue = (row) => Number(row[metric]) || 0;
    const primaryFormat = metric === 'quantity' ? number : money;
    const revenue = rows.reduce((sum, row) => sum + (Number(row.revenue) || 0), 0);
    const quantity = rows.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
    const monthly = window.DashboardCharts.aggregate(rows.filter((row) => row.month), 'month', metric);
    const monthlyTotal = new Map(monthly);
    const datedRevenue = monthly.reduce((sum, [, value]) => sum + value, 0);
    const average = monthly.length ? datedRevenue / monthly.length : 0;
    const products = window.DashboardCharts.aggregate(rows.filter((row) => row.product), 'product', metric);
    const sortedMonths = window.DashboardCharts.sortMonths(monthly);
    const lastTwo = sortedMonths.slice(-2);
    const growth = lastTwo.length === 2 && lastTwo[0][1] !== 0 ? ((lastTwo[1][1] - lastTwo[0][1]) / Math.abs(lastTwo[0][1])) * 100 : null;
    $('#kpi-sales').textContent = primaryFormat(rows.reduce((sum, row) => sum + primaryValue(row), 0));
    $('#kpi-quantity').textContent = metric === 'quantity' ? money(revenue) : number(quantity);
    $('#primary-kpi-label').textContent = metric === 'quantity' ? 'Total quantity' : 'Total sales value';
    $('#secondary-kpi-label').textContent = metric === 'quantity' ? 'Total sales value' : 'Total quantity';
    $('#secondary-kpi-context').textContent = metric === 'quantity' ? 'Sales value' : 'Units sold';
    $('#kpi-average').textContent = primaryFormat(average);
    document.querySelector('#kpi-average').closest('.kpi-card').querySelector('.kpi-top > span:first-child').textContent = `Average monthly ${metric === 'quantity' ? 'quantity' : 'sales'}`;
    $('#kpi-product').textContent = products[0]?.[0] || 'No product data';
    $('#top-product-sales').textContent = products.length ? `${primaryFormat(products[0][1])} ${metric === 'quantity' ? 'units' : 'sales value'}` : `By ${metric === 'quantity' ? 'quantity' : 'sales value'}`;
    $('#months-count').textContent = `${monthly.length.toLocaleString('en-IN')} month${monthly.length === 1 ? '' : 's'} in selection`;
    $('#sales-growth').textContent = growth === null
      ? 'Across selected records'
      : `${growth >= 0 ? '↑' : '↓'} ${Math.abs(growth).toFixed(1)}% · ${lastTwo[1][0]} vs ${lastTwo[0][0]}`;
    $('#sales-growth').classList.toggle('positive', growth !== null && growth >= 0);
    const filters = window.DashboardFilters.read();
    const chosen = filters.month.length ? filters.month.join(', ') : filters.year.length ? filters.year.join(', ') : (monthlyTotal.size ? 'ALL PERIODS' : 'NO PERIOD');
    $('#period-label').textContent = chosen.toLocaleUpperCase('en-IN');
  }
  function updateTable(rows) {
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    state.page = Math.min(state.page, pages);
    const start = (state.page - 1) * state.pageSize;
    const pageRows = rows.slice(start, start + state.pageSize);
    $('#table-count').textContent = `${total.toLocaleString('en-IN')} transaction${total === 1 ? '' : 's'}${state.search ? ' matching search' : ''}`;
    $('#page-status').textContent = total ? `${(start + 1).toLocaleString('en-IN')}–${Math.min(start + state.pageSize, total).toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')}` : '0 records';
    $('#prev-page').disabled = state.page <= 1; $('#next-page').disabled = state.page >= pages;
    $('#transaction-rows').innerHTML = pageRows.length ? pageRows.map((row) => `<tr><td title="${escapeHtml(row.invoiceNo)}">${escapeHtml(row.invoiceNo || '—')}</td><td>${escapeHtml(formatDate(row.date))}</td><td title="${escapeHtml(row.customer)}">${escapeHtml(row.customer || '—')}</td><td title="${escapeHtml(row.product)}">${escapeHtml(row.product || '—')}</td><td title="${escapeHtml(row.category)}">${escapeHtml(row.category || '—')}</td><td>${escapeHtml([row.state, row.city].filter(Boolean).join(' / ') || '—')}</td><td>${escapeHtml(row.salesperson || '—')}</td><td class="numeric">${row.quantity === null ? '—' : number(row.quantity)}</td><td class="numeric amount-cell">${row.revenue === null ? '—' : money(row.revenue)}</td></tr>`).join('') : '<tr><td colspan="9" class="empty-cell">No transactions match this view.</td></tr>';
    ensureTableTools();
  }
  function render() {
    const rows = window.DashboardFilters.apply(state.records);
    updateKpis(rows);
    window.DashboardCharts.update(rows);
    updateTable(currentRecords());
  }
  function showToast(message) {
    const toast = $('#toast'); toast.textContent = message; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
  }
  async function refresh({ initial = false } = {}) {
    if ($('#refresh-button').disabled) return;
    $('#refresh-button').disabled = true;
    $('#refresh-button').innerHTML = '<span class="refresh-icon">↻</span> Updating…';
    $('#error-banner').hidden = true;
    if (initial) $('#loading-overlay').hidden = false;
    try {
      const response = await fetch('/api/showgraph/sales', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
      if (!Array.isArray(payload.records)) throw new Error('The data service returned an unexpected response.');
      state.records = payload.records;
      state.fetchedAt = payload.fetchedAt;
      window.DashboardFilters.populate(state.records);
      state.page = 1;
      render();
      $('#updated-at').textContent = `Updated ${new Date(payload.fetchedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`;
      $('#loading-overlay').hidden = true;
      const warnings = [];
      if (payload.missingFields?.length) warnings.push(`Some columns were not found: ${payload.missingFields.join(', ')}.`);
      const issueCount = Object.values(payload.issues || {}).reduce((sum, value) => sum + value, 0);
      if (issueCount) warnings.push(`Data quality notes: ${Object.entries(payload.issues).filter(([, value]) => value).map(([key, value]) => `${key}: ${value}`).join(', ')}. Rows remain in the dashboard where possible.`);
      if (warnings.length) showToast(warnings.join(' '));
      else if (!initial) showToast('Sales data refreshed.');
      console.info('Sales source mapping', { spreadsheet: payload.spreadsheetTitle, worksheet: payload.worksheet, mappedHeaders: payload.mappedHeaders, rowCount: payload.records.length, issues: payload.issues });
    } catch (error) {
      window.DashboardCharts?.update([]);
      $('#loading-overlay').hidden = true;
      $('#error-message').textContent = error.message;
      $('#error-banner').hidden = false;
      if (!initial) showToast('Refresh failed. Showing the last loaded data if available.');
    } finally {
      $('#refresh-button').disabled = false;
      $('#refresh-button').innerHTML = '<span class="refresh-icon">↻</span> Refresh data';
    }
  }
  function initialize() {
    document.addEventListener('input', (event) => {
      const search = event.target.closest('[data-table-search]');
      if (!search) return;
      const tools = search.closest('[data-table-tools]');
      const table = document.querySelector(`table[data-table-tool-key="${tools.dataset.tableTools}"]`);
      const tableState = table && tableToolStates.get(table);
      if (!tableState) return;
      tableState.query = search.value.trim().toLocaleLowerCase('en-IN');
      applyTableTools(table);
    });
    document.addEventListener('change', (event) => {
      const order = event.target.closest('[data-table-name-order]');
      if (!order) return;
      const tools = order.closest('[data-table-tools]');
      const table = document.querySelector(`table[data-table-tool-key="${tools.dataset.tableTools}"]`);
      const tableState = table && tableToolStates.get(table);
      if (!tableState) return;
      tableState.nameOrder = order.value;
      tableState.sortColumn = null;
      applyTableTools(table);
    });
    document.addEventListener('click', (event) => {
      const header = event.target.closest('th[data-table-sort]');
      if (!header) return;
      const table = header.closest('table');
      const tableState = table && tableToolStates.get(table);
      if (!tableState) return;
      if (tableState.sortColumn === header.cellIndex) tableState.ascending = !tableState.ascending;
      else { tableState.sortColumn = header.cellIndex; tableState.ascending = true; }
      tableState.sortColumn = header.cellIndex;
      table.querySelectorAll('th[data-table-sort]').forEach((item) => item.setAttribute('aria-sort', item === header ? (tableState.ascending ? 'ascending' : 'descending') : 'none'));
      applyTableTools(table);
    });
    document.addEventListener('change', (event) => {
      if (event.target.matches('[data-filter], [data-category-filter], #show-by')) { state.page = 1; render(); }
    });
    document.querySelectorAll('[data-chart-page]').forEach((button) => button.addEventListener('click', () => {
      window.DashboardCharts.changePage(button.dataset.chartPage, Number(button.dataset.step));
      render();
    }));
    $('#clear-filters').addEventListener('click', () => { window.DashboardFilters.reset(); state.page = 1; render(); });
    $('#clear-category-filters').addEventListener('click', () => { window.DashboardFilters.clearCategories(); state.page = 1; render(); });
    const categoryPanel = $('#sidebar-categories');
    const categoryPanelMedia = window.matchMedia('(max-width: 900px)');
    if (categoryPanelMedia.matches) categoryPanel.open = false;
    if (categoryPanelMedia.addEventListener) categoryPanelMedia.addEventListener('change', (event) => { if (!event.matches) categoryPanel.open = true; });
    $('#refresh-button').addEventListener('click', () => refresh());
    $('#error-retry').addEventListener('click', () => refresh({ initial: true }));
    $('#transaction-search').addEventListener('input', (event) => { state.search = event.target.value.trim(); state.page = 1; updateTable(currentRecords()); });
    $('#page-size').addEventListener('change', (event) => { state.pageSize = Number(event.target.value); state.page = 1; updateTable(currentRecords()); });
    $('#sort-date').addEventListener('click', () => { state.sortDesc = !state.sortDesc; $('#sort-date').textContent = `Date ${state.sortDesc ? '↓' : '↑'}`; updateTable(currentRecords()); });
    $('#prev-page').addEventListener('click', () => { state.page -= 1; updateTable(currentRecords()); });
    $('#next-page').addEventListener('click', () => { state.page += 1; updateTable(currentRecords()); });
    document.querySelectorAll('.nav-link').forEach((link) => link.addEventListener('click', () => { document.querySelectorAll('.nav-link').forEach((item) => item.classList.remove('active')); link.classList.add('active'); }));
    refresh({ initial: true });
    setInterval(() => refresh(), 5 * 60 * 1000);
  }
  document.addEventListener('DOMContentLoaded', initialize);
})();
