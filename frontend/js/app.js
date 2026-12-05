(() => {
  const $ = (selector) => document.querySelector(selector);
  const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const number = (value) => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const transactionPrice = (row) => {
    const quantity = Number(row.quantity);
    const revenue = Number(row.revenue);
    return row.quantity === null || row.quantity === undefined || row.revenue === null || row.revenue === undefined
      || !Number.isFinite(quantity) || !Number.isFinite(revenue) || quantity <= 0
      ? '—'
      : money(revenue / quantity);
  };
  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
  };
  const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const state = { records: [], dateSortedRecords: null, sortDesc: true, transactionSort: 'revenue', transactionCustomerSearch: '', transactionPage: 0, fetchedAt: null, salesTarget: 310000000 };
  const transactionPageSize = 100;
  const tableToolStates = new WeakMap();
  const fiscalMonthOrder = ['apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec', 'jan', 'feb', 'mar'];
  let toastTimer;
  let targetChart;

  function ensureTableTools() {
    if (!document.body.matches('.dashboard-page, .showgraph-page')) return;
    const hasTableFilters = document.body.classList.contains('dashboard-page');
    document.querySelectorAll('.dashboard-page .table-scroll table, .showgraph-page .table-scroll table').forEach((table, index) => {
      const key = `table-${index}`;
      const monthTable = table.tHead?.rows[0]?.cells[0]?.textContent.trim().toLocaleLowerCase('en-IN') === 'month';
      if (!table.dataset.tableToolKey) table.dataset.tableToolKey = key;
      if (!tableToolStates.has(table)) {
        tableToolStates.set(table, { query: '', nameOrder: monthTable ? 'month' : 'rank', sortColumn: null, ascending: true });
        const controls = document.createElement('div');
        controls.className = 'table-tools';
        controls.dataset.tableTools = key;
        controls.innerHTML = `${hasTableFilters ? `<label class="table-search-filter">Search / filter<input type="search" data-table-search placeholder="Search rows…"></label><label class="table-name-order">Row order<select data-table-name-order>${monthTable ? '<option value="month">Apr to Mar</option>' : ''}<option value="rank">Highest to lowest</option><option value="az">A to Z</option><option value="za">Z to A</option></select></label>` : ''}<button type="button" class="table-download-button" data-table-download title="Download this table as a CSV file that opens in Excel">Download Excel</button>`;
        table.closest('.table-scroll').before(controls);
      }
      const tableState = tableToolStates.get(table);
      const controls = document.querySelector(`[data-table-tools="${table.dataset.tableToolKey}"]`);
      if (controls && hasTableFilters) {
        controls.querySelector('[data-table-search]').value = tableState.query;
        controls.querySelector('[data-table-name-order]').value = tableState.nameOrder;
      }
      if (hasTableFilters) table.querySelectorAll('thead th').forEach((header) => {
        const label = header.textContent.trim().toLocaleLowerCase('en-IN').replace(/\s+/g, ' ');
        const sortKind = /^(total\s+)?(quantity|qty|units sold)(\s+sold)?$/.test(label)
          ? 'quantity'
          : /^(total\s+(sales\s+)?(value|revenue)|sales revenue|revenue)$/.test(label) ? 'revenue' : '';
        if (sortKind) {
          header.dataset.tableSort = sortKind;
          header.tabIndex = 0;
          header.title = 'Click to sort ascending or descending';
          header.setAttribute('aria-sort', tableState.sortColumn === header.cellIndex ? (tableState.ascending ? 'ascending' : 'descending') : 'none');
        }
      });
      if (hasTableFilters) applyTableTools(table);
    });
  }
  function csvCell(value) {
    let text = String(value ?? '').replace(/\r?\n/g, ' ').trim();
    if (/^[=+\-@]/.test(text) && !Number.isFinite(Number(text))) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }
  function downloadTable(table) {
    const header = [...(table.tHead?.rows || [])].flatMap((row) => [...row.cells].map((cell) => cell.innerText.trim()));
    let rows;
    if (table.querySelector('#transaction-rows')) {
      const localQuery = tableToolStates.get(table)?.query || '';
      const customerQuery = state.transactionCustomerSearch.toLocaleLowerCase('en-IN');
      rows = currentRecords().filter((row) => !customerQuery || String(row.customer || '').toLocaleLowerCase('en-IN').includes(customerQuery))
        .filter((row) => !localQuery || [
        row.invoiceNo, row.customer, row.product,
        formatDate(row.date), row.quantity === null ? '—' : number(row.quantity),
        row.revenue === null ? '—' : money(row.revenue),
        transactionPrice(row)
      ].some((value) => String(value || '').toLocaleLowerCase('en-IN').includes(localQuery))).map((row) => [
        row.invoiceNo || '—', formatDate(row.date), row.customer || '—', row.product || '—',
        transactionPrice(row),
        row.quantity === null ? '—' : number(row.quantity),
        row.revenue === null ? '—' : money(row.revenue)
      ]);
    } else {
      rows = [...table.tBodies].flatMap((body) => [...body.rows]
        .filter((row) => !row.hidden && !row.querySelector('.empty-cell'))
        .map((row) => [...row.cells].map((cell) => cell.innerText.trim())));
      rows.push(...[...(table.tFoot?.rows || [])].map((row) => [...row.cells].map((cell) => cell.innerText.trim())));
    }
    if (!header.length || !rows.length) {
      showToast('There is no table data to download.');
      return;
    }
    const content = `\ufeff${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    const name = (table.getAttribute('aria-label') || 'section-data').toLocaleLowerCase('en-IN')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section-data';
    link.href = url;
    link.download = `delight-sales-data-${name}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    } else if (tableState.nameOrder === 'rank') {
      // Keep the metric ranking supplied by the dashboard renderer.
    } else if (tableState.nameOrder === 'month') {
      rows.sort((a, b) => {
        const left = fiscalMonthOrder.indexOf((a.cells[0]?.textContent || '').trim().toLocaleLowerCase('en-IN').slice(0, 3));
        const right = fiscalMonthOrder.indexOf((b.cells[0]?.textContent || '').trim().toLocaleLowerCase('en-IN').slice(0, 3));
        if (left < 0 || right < 0) return left === right ? 0 : left < 0 ? 1 : -1;
        return left - right;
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
    const source = state.transactionSort === 'date' ? (state.dateSortedRecords || (state.dateSortedRecords = [...state.records].sort((a, b) => (a.date || '').localeCompare(b.date || '') * (state.sortDesc ? -1 : 1)))) : state.records;
    return window.DashboardFilters.apply(source);
  }
  function updateKpis(rows) {
    const revenue = rows.reduce((sum, row) => sum + (Number(row.revenue) || 0), 0);
    const quantity = rows.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
    const monthly = window.DashboardCharts.aggregate(rows.filter((row) => row.month), 'month', 'revenue');
    const monthlyTotal = new Map(monthly);
    const average = monthly.length ? monthly.reduce((sum, [, value]) => sum + value, 0) / monthly.length : 0;
    const products = window.DashboardCharts.aggregate(rows.filter((row) => row.product), 'product', 'revenue');
    const sortedMonths = window.DashboardCharts.sortMonths(monthly);
    const lastTwo = sortedMonths.slice(-2);
    const growth = lastTwo.length === 2 && lastTwo[0][1] !== 0 ? ((lastTwo[1][1] - lastTwo[0][1]) / Math.abs(lastTwo[0][1])) * 100 : null;
    $('#kpi-sales').textContent = money(revenue);
    $('#kpi-quantity').textContent = number(quantity);
    $('#primary-kpi-label').textContent = 'Total sales value';
    $('#secondary-kpi-label').textContent = 'Total quantity';
    $('#secondary-kpi-context').textContent = 'Units sold';
    $('#kpi-average').textContent = money(average);
    document.querySelector('#kpi-average').closest('.kpi-card').querySelector('.kpi-top > span:first-child').textContent = 'Average monthly sales';
    $('#kpi-product').textContent = products[0]?.[0] || 'No product data';
    $('#top-product-sales').textContent = products.length ? `${money(products[0][1])} sales value` : 'By sales value';
    $('#months-count').textContent = `${monthly.length.toLocaleString('en-IN')} month${monthly.length === 1 ? '' : 's'} in selection`;
    $('#sales-growth').textContent = growth === null
      ? 'Across selected records'
      : `${growth >= 0 ? '↑' : '↓'} ${Math.abs(growth).toFixed(1)}% · ${lastTwo[1][0]} vs ${lastTwo[0][0]}`;
    $('#sales-growth').classList.toggle('positive', growth !== null && growth >= 0);
    const filters = window.DashboardFilters.read();
    const chosen = filters.month.length ? filters.month.join(', ') : filters.year.length ? filters.year.join(', ') : (monthlyTotal.size ? 'ALL PERIODS' : 'NO PERIOD');
    $('#period-label').textContent = chosen.toLocaleUpperCase('en-IN');
  }
  function updateAnnualTarget(rows) {
    const now = new Date();
    const currentStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const calendarMonthForRow = (row) => {
      const dateMonth = String(row.date || '').match(/^\d{4}-(\d{2})/);
      if (dateMonth) return Number(dateMonth[1]) - 1;
      const month = String(row.month || '').trim();
      const numericMonth = month.match(/^(?:\d{4}[-/])?(\d{1,2})$/);
      if (numericMonth && Number(numericMonth[1]) >= 1 && Number(numericMonth[1]) <= 12) return Number(numericMonth[1]) - 1;
      const monthName = month.match(/^([a-z]+)/i);
      return monthName ? monthNames.findIndex((name) => name.toLowerCase().startsWith(monthName[1].slice(0, 3).toLowerCase())) : -1;
    };
    const fiscalStartForRow = (row) => {
      const fiscalYear = String(row.year || '').match(/(\d{4})\s*[-–/]\s*(?:\d{2}|\d{4})\b/);
      if (fiscalYear) return Number(fiscalYear[1]);
      const dateYear = String(row.date || '').match(/^(\d{4})-(\d{2})/);
      if (dateYear) return Number(dateYear[1]) - (Number(dateYear[2]) < 4 ? 1 : 0);
      const calendarYear = String(row.year || '').match(/\b(\d{4})\b/);
      if (!calendarYear) return null;
      const month = calendarMonthForRow(row);
      return Number(calendarYear[1]) - (month >= 0 && month < 3 ? 1 : 0);
    };
    const latestFiscalYear = (records) => {
      let latest = -Infinity;
      for (const row of records) {
        const year = fiscalStartForRow(row);
        if (Number.isFinite(year) && year > latest) latest = year;
      }
      return latest;
    };
    const filteredYear = latestFiscalYear(rows);
    const allYear = filteredYear === -Infinity ? latestFiscalYear(state.records) : filteredYear;
    const startYear = allYear === -Infinity ? currentStartYear : allYear;
    const endYear = startYear + 1;
    const target = state.salesTarget;
    const monthLabels = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
    const monthlyRevenue = Array(monthLabels.length).fill(0);
    for (const row of rows) {
      if (fiscalStartForRow(row) !== startYear) continue;
      const calendarMonth = calendarMonthForRow(row);
      if (calendarMonth < 0) continue;
      const monthIndex = (calendarMonth + 9) % 12;
      monthlyRevenue[monthIndex] += Number(row.revenue) || 0;
    }
    let runningRevenue = 0;
    const cumulativeRevenue = monthlyRevenue.map((value) => (runningRevenue += value));
    const targetPace = monthLabels.map((_, index) => target * (index + 1) / monthLabels.length);
    const revenue = monthlyRevenue.reduce((sum, value) => sum + value, 0);
    const percent = revenue / target * 100;
    const shownPercent = Math.max(0, Math.min(100, percent));
    const formatCrores = (value) => `₹${(value / 10000000).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} Cr`;
    const formatGoalCrores = (value) => {
      const crores = value / 10000000;
      const amount = Number.isInteger(crores) ? crores.toLocaleString('en-IN') : crores.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return `₹${amount}`;
    };
    $('#fy-target-heading-goal').textContent = `${formatGoalCrores(target)} crore`;
    $('#fy-target-goal').textContent = `${formatGoalCrores(target)} Cr goal`;
    $('#fy-target-year').textContent = `FY ${startYear}–${String(endYear).slice(-2)}`;
    $('#fy-target-achieved').textContent = `${formatCrores(revenue)} achieved`;
    $('#fy-target-remaining').textContent = revenue < target ? `${formatCrores(target - revenue)} left` : `${formatCrores(revenue - target)} above goal`;
    $('#fy-target-percent').textContent = `${percent.toLocaleString('en-IN', { maximumFractionDigits: 1 })}% achieved`;
    $('#fy-target-fill').style.width = `${shownPercent}%`;
    $('#fy-target-rocket').style.left = `${shownPercent}%`;
    $('#fy-target-track').setAttribute('aria-valuenow', shownPercent.toFixed(1));
    const chartData = {
      labels: monthLabels,
      datasets: [
        { label: 'Cumulative sales', data: cumulativeRevenue, borderColor: '#149b8e', backgroundColor: 'rgba(20,155,142,.12)', borderWidth: 2, fill: true, tension: .3, pointRadius: 2, pointHoverRadius: 4 },
        { label: 'Target pace', data: targetPace, borderColor: '#e5a84e', backgroundColor: 'transparent', borderDash: [5, 4], borderWidth: 2, fill: false, tension: 0, pointRadius: 0, pointHoverRadius: 3 }
      ]
    };
    const canvas = $('#fy-target-chart');
    canvas.setAttribute('aria-label', `Cumulative monthly sales compared with target pace for FY ${startYear}–${String(endYear).slice(-2)}`);
    const chartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 7, padding: 12, font: { size: 9 } } },
        tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${formatCrores(context.parsed.y)}` } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0, font: { size: 9 } } },
        y: { beginAtZero: true, grid: { color: '#edf1f4' }, ticks: { maxTicksLimit: 4, callback: (value) => `₹${(Number(value) / 10000000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} Cr` } }
      }
    };
    if (targetChart) {
      targetChart.data = chartData;
      targetChart.options = chartOptions;
      targetChart.update();
    } else {
      targetChart = new Chart(canvas, { type: 'line', data: chartData, options: chartOptions });
    }
  }
  function updateTable(rows) {
    const query = state.transactionCustomerSearch.toLocaleLowerCase('en-IN');
    if (query) rows = rows.filter((row) => String(row.customer || '').toLocaleLowerCase('en-IN').includes(query));
    const total = rows.length;
    $('#table-count').textContent = `${total.toLocaleString('en-IN')} transaction${total === 1 ? '' : 's'}${query ? ' matching customer' : ''}`;
    const pageCount = Math.max(1, Math.ceil(total / transactionPageSize));
    state.transactionPage = Math.min(state.transactionPage, pageCount - 1);
    const pageStart = state.transactionPage * transactionPageSize;
    const visibleRows = rows.slice(pageStart, pageStart + transactionPageSize);
    $('#transaction-rows').innerHTML = visibleRows.length ? visibleRows.map((row) => {
      return `<tr><td title="${escapeHtml(row.invoiceNo)}">${escapeHtml(row.invoiceNo || '—')}</td><td>${escapeHtml(formatDate(row.date))}</td><td title="${escapeHtml(row.customer)}">${escapeHtml(row.customer || '—')}</td><td title="${escapeHtml(row.product)}">${escapeHtml(row.product || '—')}</td><td class="numeric">${transactionPrice(row)}</td><td class="numeric">${row.quantity === null ? '—' : number(row.quantity)}</td><td class="numeric amount-cell">${row.revenue === null ? '—' : money(row.revenue)}</td></tr>`;
    }).join('') : '<tr><td colspan="7" class="empty-cell">No transactions match this view.</td></tr>';
    const pager = $('#transaction-pagination');
    pager.replaceChildren();
    if (total > transactionPageSize) {
      const summary = document.createElement('span');
      summary.textContent = `Showing ${(pageStart + 1).toLocaleString('en-IN')}–${Math.min(pageStart + transactionPageSize, total).toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')}`;
      const buttons = document.createElement('div');
      const previous = document.createElement('button');
      previous.type = 'button'; previous.textContent = '‹'; previous.setAttribute('aria-label', 'Previous transaction page'); previous.disabled = state.transactionPage === 0;
      previous.addEventListener('click', () => { state.transactionPage -= 1; updateTable(currentRecords()); });
      const next = document.createElement('button');
      next.type = 'button'; next.textContent = '›'; next.setAttribute('aria-label', 'Next transaction page'); next.disabled = state.transactionPage >= pageCount - 1;
      next.addEventListener('click', () => { state.transactionPage += 1; updateTable(currentRecords()); });
      buttons.append(previous, next); pager.append(summary, buttons);
    }
    ensureTableTools();
  }
  function render() {
    const source = state.transactionSort === 'date'
      ? (state.dateSortedRecords || (state.dateSortedRecords = [...state.records].sort((a, b) => (a.date || '').localeCompare(b.date || '') * (state.sortDesc ? -1 : 1))))
      : state.records;
    const rows = window.DashboardFilters.apply(source);
    updateKpis(rows);
    updateAnnualTarget(rows);
    window.DashboardCharts.update(rows);
    updateTable(rows);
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
      const response = await fetch('/api/sales', { cache: 'no-store' });
      if (response.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
      if (!Array.isArray(payload.records)) throw new Error('The data service returned an unexpected response.');
      state.records = payload.records;
      state.records.sort((a, b) => (Number(b.revenue) || 0) - (Number(a.revenue) || 0));
      state.dateSortedRecords = null;
      state.transactionPage = 0;
      state.salesTarget = Number(payload.salesTarget) || 310000000;
      state.fetchedAt = payload.fetchedAt;
      window.DashboardFilters.populate(state.records, payload.focusedProducts, payload.focusedCustomers, {
        states: payload.focusedStates,
        categories: payload.focusedCategories,
        existingDistributors: payload.focusedExistingDistributors,
        targetDistributors: payload.focusedTargetDistributors
      });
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
      const download = event.target.closest('[data-table-download]');
      if (download) {
        downloadTable(download.closest('.table-tools').nextElementSibling.querySelector('table'));
        return;
      }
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
      if (event.target.matches('[data-filter], [data-category-filter], [data-focus-filter], [data-show-by]')) { state.transactionPage = 0; render(); }
    });
    document.querySelectorAll('[data-chart-page]').forEach((button) => button.addEventListener('click', () => {
      window.DashboardCharts.changePage(button.dataset.chartPage, Number(button.dataset.step));
      render();
    }));
    $('#clear-filters').addEventListener('click', () => { window.DashboardFilters.reset(); state.transactionPage = 0; render(); });
    const categoryPanelMedia = window.matchMedia('(max-width: 900px)');
    const sidebarFilterPanels = document.querySelectorAll('.sidebar-categories');
    sidebarFilterPanels.forEach((panel) => panel.addEventListener('toggle', () => {
      if (!panel.open || !categoryPanelMedia.matches) return;
      sidebarFilterPanels.forEach((other) => { if (other !== panel) other.open = false; });
    }));
    if (categoryPanelMedia.matches) sidebarFilterPanels.forEach((panel) => { panel.open = false; });
    if (categoryPanelMedia.addEventListener) categoryPanelMedia.addEventListener('change', (event) => {
      if (!event.matches) $('#sidebar-focused-states').open = true;
    });
    $('#refresh-button').addEventListener('click', () => refresh());
    $('#error-retry').addEventListener('click', () => refresh({ initial: true }));
    let transactionSearchTimer;
    $('#transaction-search').addEventListener('input', (event) => {
      state.transactionCustomerSearch = event.target.value.trim();
      state.transactionPage = 0;
      clearTimeout(transactionSearchTimer);
      transactionSearchTimer = setTimeout(() => updateTable(currentRecords()), 120);
    });
    $('#sort-date').textContent = 'Revenue ↓';
    $('#sort-date').addEventListener('click', () => {
      if (state.transactionSort !== 'date') { state.transactionSort = 'date'; state.sortDesc = true; }
      else state.sortDesc = !state.sortDesc;
      state.dateSortedRecords = [...state.records].sort((a, b) => (a.date || '').localeCompare(b.date || '') * (state.sortDesc ? -1 : 1));
      state.transactionPage = 0;
      $('#sort-date').textContent = `Date ${state.sortDesc ? '↓' : '↑'}`;
      updateTable(currentRecords());
    });
    document.querySelectorAll('.nav-link').forEach((link) => link.addEventListener('click', () => { document.querySelectorAll('.nav-link').forEach((item) => item.classList.remove('active')); link.classList.add('active'); }));
    refresh({ initial: true });
    setInterval(() => refresh(), 5 * 60 * 1000);
  }
  document.addEventListener('DOMContentLoaded', initialize);
})();
