(() => {
  const palette = ['#12a69a', '#477cf0', '#8e70db', '#f0a64d', '#e46d80', '#55a7cf', '#7bb866', '#d37ab5', '#9aafc7', '#dbbd55'];
  const charts = {};
  const chartPageIndexes = {};
  const pageSize = 10;
  let selectedCityMonth = '';
  let currentRecords = [];
  let cityMonthFilterBound = false;
  const nameKey = (value) => String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN');
  const preferredName = (current, candidate) => /^[A-Z]/.test(current) || !/^[A-Z]/.test(candidate) ? current : candidate;
  const inr = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  const compact = (value) => new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(value || 0);
  function aggregate(records, key, metric = 'revenue') {
    const map = new Map();
    for (const record of records) {
      const name = String(record[key] || 'Unspecified').trim().replace(/\s+/g, ' ');
      const canonical = nameKey(name);
      const current = map.get(canonical) || { name, value: 0 };
      current.name = preferredName(current.name, name);
      current.value += Number(record[metric]) || 0;
      map.set(canonical, current);
    }
    return [...map.values()].map(({ name, value }) => [name, value]).sort((a, b) => b[1] - a[1]);
  }
  function monthlySales(records) {
    const months = new Map();
    for (const record of records) {
      if (!record.month) continue;
      const month = months.get(record.month) || { revenue: 0, quantity: 0, transactions: 0 };
      month.revenue += Number(record.revenue) || 0;
      month.quantity += Number(record.quantity) || 0;
      month.transactions += 1;
      months.set(record.month, month);
    }
    return [...months.entries()].sort(monthSort);
  }
  function customerMonthSales(records) {
    const sales = new Map();
    for (const record of records) {
      if (!record.customer || !record.month) continue;
      const key = `${nameKey(record.customer)}\u0000${record.month}`;
      const sale = sales.get(key) || { customer: record.customer, month: record.month, revenue: 0 };
      sale.customer = preferredName(sale.customer, record.customer);
      sale.revenue += Number(record.revenue) || 0;
      sales.set(key, sale);
    }
    return [...sales.values()].sort((a, b) => b.revenue - a.revenue
      || a.customer.localeCompare(b.customer, 'en-IN', { sensitivity: 'base' })
      || monthSort([a.month], [b.month]));
  }
  function stateSales(records) {
    const states = new Map();
    for (const record of records) {
      if (!record.state) continue;
      const key = nameKey(record.state);
      const stateName = String(record.state).trim().replace(/\s+/g, ' ');
      const state = states.get(key) || { name: stateName, revenue: 0, quantity: 0 };
      state.name = preferredName(state.name, stateName);
      state.revenue += Number(record.revenue) || 0;
      state.quantity += Number(record.quantity) || 0;
      states.set(key, state);
    }
    return [...states.entries()]
      .map(([, values]) => values)
      .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name, 'en-IN', { sensitivity: 'base' }));
  }
  function monthSort([a], [b]) {
    const parse = (name) => {
      const iso = name.match(/^(\d{4})[-/.](\d{1,2})/);
      if (iso) return Number(iso[1]) * 12 + Number(iso[2]) - 1;
      const named = name.match(/^([a-z]+)(?:[\s/-]+(\d{4}))?$/i);
      if (named) {
        const date = new Date(`${named[1]} 1, ${named[2] || '2000'}`);
        if (!Number.isNaN(date.getTime())) return date.getFullYear() * 12 + date.getMonth();
      }
      const date = new Date(name);
      return Number.isNaN(date.getTime()) ? Number.MAX_SAFE_INTEGER : date.getFullYear() * 12 + date.getMonth();
    };
    return parse(a) - parse(b) || a.localeCompare(b);
  }
  function horizontalAxes() {
    return {
      x: { type: 'linear', beginAtZero: true, border: { display: false }, grid: { color: '#edf0f4' }, ticks: { color: '#9aa5b2', font: { family: 'DM Sans', size: 10 }, callback: compact } },
      y: { type: 'category', grid: { display: false }, border: { display: false }, ticks: { color: '#94a0ae', font: { family: 'DM Sans', size: 10 }, autoSkip: false } }
    };
  }
  function pageEntries(entries, key, size = pageSize) {
    const total = entries.length;
    const pageCount = Math.max(1, Math.ceil(total / size));
    const page = Math.min(chartPageIndexes[key] || 0, pageCount - 1);
    chartPageIndexes[key] = page;
    const start = page * size;
    const pager = document.querySelector(`[data-chart-pager="${key}"]`);
    if (pager) {
      pager.querySelector('span').textContent = total ? `${start + 1}–${Math.min(start + size, total)} of ${total}` : '0 of 0';
      pager.querySelector('[data-step="-1"]').disabled = page === 0;
      pager.querySelector('[data-step="1"]').disabled = page >= pageCount - 1;
    }
    return { items: entries.slice(start, start + size), offset: start };
  }
  function changePage(key, step) {
    chartPageIndexes[key] = Math.max(0, (chartPageIndexes[key] || 0) + step);
  }
  function render(id, config) {
    if (!window.Chart) return;
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(document.getElementById(id), config);
  }
  function baseOptions(indexAxis = 'x') {
    return { responsive: true, maintainAspectRatio: false, indexAxis, plugins: { legend: { display: false }, tooltip: { backgroundColor: '#142b49', padding: 10, titleFont: { family: 'DM Sans' }, bodyFont: { family: 'DM Sans' }, callbacks: { label: (context) => `${context.dataset.label || ''} ${inr(context.parsed.y ?? context.parsed.x)}` } } }, scales: { x: { grid: { display: false }, border: { display: false }, ticks: { color: '#94a0ae', font: { family: 'DM Sans', size: 10 }, maxRotation: 0, autoSkip: true } }, y: { beginAtZero: true, border: { display: false, dash: [3, 4] }, grid: { color: '#edf0f4' }, ticks: { color: '#9aa5b2', font: { family: 'DM Sans', size: 10 }, callback: compact } } } };
  }
  function metricFor(section) {
    if (document.body.classList.contains('dashboard-page') && ['geography', 'cities', 'salespeople'].includes(section)) return 'revenue';
    return document.querySelector(`[data-show-by="${section}"]`)?.value === 'quantity' ? 'quantity' : 'revenue';
  }
  function metricLabel(metric) {
    return metric === 'quantity' ? 'Quantity' : 'Sales value';
  }
  function metricHeadingLabel(metric) {
    return metric === 'quantity' ? 'Quantity' : 'Sales Value';
  }
  function formatMetric(value, metric) {
    return metric === 'quantity' ? Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : inr(value);
  }
  function update(records) {
    currentRecords = records;
    const performanceMetric = metricFor('performance');
    const performanceLabel = metricLabel(performanceMetric);
    const productMetric = metricFor('products');
    const productLabel = metricLabel(productMetric);
    const categoryMetric = metricFor('category');
    const categoryLabel = metricLabel(categoryMetric);
    const customerMetric = metricFor('customers');
    const customerLabel = metricLabel(customerMetric);
    const geographyMetric = metricFor('geography');
    const geographyLabel = metricLabel(geographyMetric);
    const teamMetric = metricFor('salespeople');
    const teamLabel = metricLabel(teamMetric);
    const cityMetric = metricFor('cities');
    const cityLabel = metricLabel(cityMetric);
    const monthData = monthlySales(records);
    const growth = monthData.map((item, index) => index === 0 || !monthData[index - 1][1][performanceMetric] ? null : ((item[1][performanceMetric] - monthData[index - 1][1][performanceMetric]) / Math.abs(monthData[index - 1][1][performanceMetric])) * 100);
    document.querySelector('#performance h2').textContent = `Month-wise ${metricHeadingLabel(performanceMetric)}`;
    document.querySelector('#performance .chart-legend span:first-child').textContent = performanceLabel;
    render('trend-chart', { type: 'bar', data: { labels: monthData.map(([name]) => name), datasets: [{ type: 'bar', label: performanceLabel, data: monthData.map(([, value]) => value[performanceMetric]), backgroundColor: '#12a69a', hoverBackgroundColor: '#0d9288', borderRadius: 5, maxBarThickness: 38, yAxisID: 'y' }, { type: 'line', label: 'Monthly growth', data: growth, borderColor: '#9aadd3', backgroundColor: '#9aadd3', borderDash: [5, 4], pointRadius: 3, pointBackgroundColor: '#fff', pointBorderWidth: 2, tension: .3, yAxisID: 'growth' }] }, options: { ...baseOptions(), interaction: { mode: 'index', intersect: false }, scales: { ...baseOptions().scales, growth: { position: 'right', grid: { display: false }, border: { display: false }, ticks: { color: '#a1aec3', font: { family: 'DM Sans', size: 9 }, callback: (v) => `${v}%` } } }, plugins: { ...baseOptions().plugins, tooltip: { ...baseOptions().plugins.tooltip, callbacks: { label: (c) => c.dataset.yAxisID === 'growth' ? ` Growth ${c.parsed.y === null ? '—' : `${c.parsed.y.toFixed(1)}%`}` : ` ${performanceLabel} ${formatMetric(c.parsed.y, performanceMetric)}` } } } } });
    const monthlyRevenue = monthData.reduce((sum, [, month]) => sum + month.revenue, 0);
    const monthlyQuantity = monthData.reduce((sum, [, month]) => sum + month.quantity, 0);
    const monthlyTransactions = monthData.reduce((sum, [, month]) => sum + month.transactions, 0);
    document.getElementById('monthly-sales-rows').innerHTML = monthData.map(([name, month]) => `<tr><td>${escapeHtml(name)}</td><td class="numeric amount-cell">${inr(month.revenue)}</td><td class="numeric">${Number(month.quantity).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td><td class="numeric">${month.transactions.toLocaleString('en-IN')}</td></tr>`).join('') || '<tr><td colspan="4" class="empty-cell">No monthly sales data for this selection.</td></tr>';
    document.getElementById('monthly-sales-total').innerHTML = monthData.length ? `<tr><th>Total</th><th class="numeric">${inr(monthlyRevenue)}</th><th class="numeric">${monthlyQuantity.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</th><th class="numeric">${monthlyTransactions.toLocaleString('en-IN')}</th></tr>` : '';

    const productRecords = records.filter((record) => record.product);
    const productTotals = aggregate(productRecords, 'product', productMetric);
    const productValueTotal = productTotals.reduce((sum, [, value]) => sum + value, 0);
    const productPage = pageEntries(productTotals, 'products');
    const topProducts = productPage.items.reverse();
    document.querySelector('#products .product-analytics-panel h2').textContent = `Products by ${metricHeadingLabel(productMetric)}`;
    document.querySelector('#products .product-analytics-panel .chart-legend').style.display = 'none';
    document.getElementById('product-chart').setAttribute('aria-label', `Products by ${productLabel.toLowerCase()}`);
    render('product-chart', { type: 'bar', data: { labels: topProducts.map(([name]) => name), datasets: [{ label: productLabel, data: topProducts.map(([, value]) => value), backgroundColor: productMetric === 'quantity' ? '#477cf0' : '#ccebe6', borderRadius: 4, maxBarThickness: 15, xAxisID: 'x' }] }, options: { ...baseOptions('y'), plugins: { ...baseOptions('y').plugins, tooltip: { ...baseOptions('y').plugins.tooltip, callbacks: { label: (c) => ` ${productLabel} ${formatMetric(c.parsed.x, productMetric)}` } } }, scales: horizontalAxes() } });
    const productMonths = monthlySales(records).map(([month]) => month);
    document.querySelector('#products .product-table-heading h3').textContent = `Product ${metricHeadingLabel(productMetric)} details`;
    document.querySelector('#products .product-revenue-table').setAttribute('aria-label', `Monthly product ${productLabel.toLowerCase()}`);
    const productMonthValues = new Map();
    const productMonthTotals = new Map(productMonths.map((month) => [month, 0]));
    for (const record of productRecords) {
      if (!record.month) continue;
      const productKey = nameKey(record.product);
      if (!productMonthValues.has(productKey)) productMonthValues.set(productKey, new Map());
      const value = Number(record[productMetric]) || 0;
      const monthValues = productMonthValues.get(productKey);
      monthValues.set(record.month, (monthValues.get(record.month) || 0) + value);
      productMonthTotals.set(record.month, (productMonthTotals.get(record.month) || 0) + value);
    }
    document.getElementById('product-revenue-head').innerHTML = `<tr><th>Product</th><th class="numeric">Total ${productLabel.toLowerCase()}</th>${productMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
    document.getElementById('product-revenue-rows').innerHTML = productTotals.map(([name, total]) => {
      const monthValues = productMonthValues.get(nameKey(name)) || new Map();
      return `<tr><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${formatMetric(total, productMetric)}</td>${productMonths.map((month) => `<td class="numeric amount-cell">${formatMetric(monthValues.get(month) || 0, productMetric)}</td>`).join('')}</tr>`;
    }).join('') || `<tr><td colspan="${productMonths.length + 2}" class="empty-cell">No product sales match this selection.</td></tr>`;
    document.getElementById('product-revenue-total').innerHTML = productTotals.length ? `<tr><th>Total</th><th class="numeric">${formatMetric(productValueTotal, productMetric)}</th>${productMonths.map((month) => `<th class="numeric">${formatMetric(productMonthTotals.get(month) || 0, productMetric)}</th>`).join('')}</tr>` : '';

    document.querySelector('#products .category-mix-panel h2').textContent = `Category ${metricHeadingLabel(categoryMetric)}`;
    const categories = aggregate(records.filter((record) => record.category), 'category', categoryMetric);
    const categoryTotal = categories.reduce((sum, [, value]) => sum + value, 0);
    const categoryMonths = monthlySales(records).map(([month]) => month);
    const categoryMonthTotals = new Map(categoryMonths.map((month) => [month, 0]));
    const categoryMonthRevenue = new Map();
    for (const record of records) {
      if (!record.category || !record.month) continue;
      const categoryKey = nameKey(record.category);
      if (!categoryMonthRevenue.has(categoryKey)) categoryMonthRevenue.set(categoryKey, new Map());
      const value = Number(record[categoryMetric]) || 0;
      const monthRevenue = categoryMonthRevenue.get(categoryKey);
      monthRevenue.set(record.month, (monthRevenue.get(record.month) || 0) + value);
      categoryMonthTotals.set(record.month, (categoryMonthTotals.get(record.month) || 0) + value);
    }
    const categoryTableRows = categories;
    document.getElementById('category-month-head').innerHTML = `<tr><th>Category</th><th class="numeric">Total ${categoryLabel.toLowerCase()}</th>${categoryMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
    document.querySelector('#products .category-contribution-table').setAttribute('aria-label', `Category ${categoryLabel.toLowerCase()} by month`);
    document.getElementById('category-contribution-rows').innerHTML = categoryTableRows.map(([name, revenue], index) => {
      const monthValues = categoryMonthRevenue.get(nameKey(name)) || new Map();
      return `<tr><td><span class="category-name"><i style="--category-color:${palette[index % palette.length]}"></i>${escapeHtml(name)}</span></td><td class="numeric amount-cell">${formatMetric(revenue, categoryMetric)}</td>${categoryMonths.map((month) => `<td class="numeric amount-cell">${formatMetric(monthValues.get(month) || 0, categoryMetric)}</td>`).join('')}</tr>`;
    }).join('') || `<tr><td colspan="${categoryMonths.length + 2}" class="empty-cell">No category sales match this selection.</td></tr>`;
    document.getElementById('category-contribution-total').innerHTML = categories.length ? `<tr><th>Total</th><th class="numeric">${formatMetric(categoryTotal, categoryMetric)}</th>${categoryMonths.map((month) => `<th class="numeric">${formatMetric(categoryMonthTotals.get(month) || 0, categoryMetric)}</th>`).join('')}</tr>` : '';
    const categoryTrendGrid = document.getElementById('category-chart');
    if (categoryTrendGrid) {
      const categoryPanelNote = document.querySelector('.category-mix-panel .panel-note');
      if (categoryPanelNote) categoryPanelNote.textContent = `MONTHLY ${categoryLabel.toUpperCase()} BY CATEGORY`;
      const trendPage = pageEntries(categoryTableRows, 'category-trends', 10);
      categoryTrendGrid.innerHTML = trendPage.items.map(([name, total], index) => {
        const values = categoryMonths.map((month) => categoryMonthRevenue.get(nameKey(name))?.get(month) || 0);
        const width = 240; const height = 54; const pad = 6;
        const minValue = Math.min(...values); const maxValue = Math.max(...values);
        const range = maxValue - minValue || Math.max(maxValue * .1, 1);
        const low = minValue === maxValue ? minValue - range / 2 : minValue;
        const high = minValue === maxValue ? maxValue + range / 2 : maxValue;
        const points = values.map((value, pointIndex) => `${pad + pointIndex * (width - pad * 2) / Math.max(1, values.length - 1)},${height - pad - ((value - low) / (high - low)) * (height - pad * 2)}`);
        const color = palette[index % palette.length];
        const pointMarks = values.map((value, pointIndex) => {
          const x = pad + pointIndex * (width - pad * 2) / Math.max(1, values.length - 1);
          const y = height - pad - ((value - low) / (high - low)) * (height - pad * 2);
          return `<circle cx="${x}" cy="${y}" r="2.6" fill="#fff" stroke="${color}" stroke-width="2"><title>${escapeHtml(categoryMonths[pointIndex] || '')}: ${formatMetric(value, categoryMetric)}</title></circle>`;
        }).join('');
        return `<article class="category-trend-card" role="listitem"><div class="category-trend-card-heading"><strong title="${escapeHtml(name)}">${escapeHtml(name)}</strong><span>${formatMetric(total, categoryMetric)}</span></div><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(name)} monthly ${categoryLabel.toLowerCase()} trend"><polyline points="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></polyline>${pointMarks}</svg><div class="category-trend-card-axis"><span>${escapeHtml(categoryMonths[0] || 'No month data')}</span><span>${escapeHtml(categoryMonths.at(-1) || '')}</span></div></article>`;
      }).join('') || '<div class="empty-cell">No category trend data for this selection.</div>';
    }

    const customerMonthsAll = monthlySales(records).map(([month]) => month);
    const allCustomerMonthValues = new Map();
    for (const record of records) {
      if (!record.customer || !record.month) continue;
      const customerKey = nameKey(record.customer);
      if (!allCustomerMonthValues.has(customerKey)) allCustomerMonthValues.set(customerKey, new Map());
      const value = Number(record[customerMetric]) || 0;
      const monthValues = allCustomerMonthValues.get(customerKey);
      monthValues.set(record.month, (monthValues.get(record.month) || 0) + value);
    }
    const customerTableRows = aggregate(records.filter((record) => record.customer), 'customer', customerMetric);
    const topCustomers = customerTableRows.slice(0, 10).reverse();
    document.querySelector('#customers h2').textContent = `Customers by ${metricHeadingLabel(customerMetric)}`;
    document.querySelector('#customers .customer-table-heading h3').textContent = `Customer ${metricHeadingLabel(customerMetric)} by month`;
    document.querySelector('#customers .customer-chart-card:first-child h3').textContent = `Top customers by ${metricHeadingLabel(customerMetric)}`;
    document.querySelector('#customers .customer-chart-card:nth-child(2) h3').textContent = `Monthly ${metricHeadingLabel(customerMetric)} by customer`;
    document.querySelector('#customers .customer-revenue-table').setAttribute('aria-label', `Customer ${customerLabel.toLowerCase()} by month`);
    document.getElementById('customer-revenue-chart').setAttribute('aria-label', `Top customers by ${customerLabel.toLowerCase()}`);
    document.getElementById('customer-monthly-chart').setAttribute('aria-label', `Monthly ${customerLabel.toLowerCase()} trends by customer`);
    const topCustomerValues = topCustomers.map(([, total]) => total);
    const customerRevenueOptions = baseOptions('y');
    render('customer-revenue-chart', { type: 'bar', data: { labels: topCustomers.map(([name]) => name), datasets: [{ label: `Total ${customerLabel.toLowerCase()}`, data: topCustomerValues, backgroundColor: '#477cf0', borderRadius: 5, maxBarThickness: 22 }] }, options: { ...customerRevenueOptions, scales: horizontalAxes(), plugins: { ...customerRevenueOptions.plugins, tooltip: { ...customerRevenueOptions.plugins.tooltip, callbacks: { label: (context) => ` ${customerLabel} ${formatMetric(context.parsed.x, customerMetric)}` } } } } });

    const customerTrendPage = pageEntries(customerTableRows, 'customer-trends', 5);
    const topCustomerNames = customerTrendPage.items.map(([name]) => name);
    const topCustomerSet = new Set(topCustomerNames.map(nameKey));
    const customerMonths = monthlySales(records.filter((record) => topCustomerSet.has(nameKey(record.customer))));
    const customerTrendOptions = baseOptions();
    render('customer-monthly-chart', { type: 'line', data: { labels: customerMonths.map(([name]) => name), datasets: topCustomerNames.map((name, index) => ({ label: name, data: customerMonths.map(([month]) => allCustomerMonthValues.get(nameKey(name))?.get(month) || 0), borderColor: palette[index], backgroundColor: palette[index], pointBackgroundColor: '#fff', pointBorderColor: palette[index], pointBorderWidth: 2, pointRadius: 3, borderWidth: 2, tension: .3 })) }, options: { ...customerTrendOptions, interaction: { mode: 'index', intersect: false }, plugins: { ...customerTrendOptions.plugins, legend: { display: true, position: 'bottom', labels: { boxWidth: 8, boxHeight: 8, color: '#718198', font: { family: 'DM Sans', size: 10 }, usePointStyle: true, pointStyle: 'circle' } } } } });

    const customerPage = pageEntries(customerTableRows, 'customers');
    document.getElementById('customer-month-head').innerHTML = `<tr><th>Customer name</th><th class="numeric">Total ${customerLabel.toLowerCase()}</th>${customerMonthsAll.map((month) => `<th class="numeric">${escapeHtml(month)}</th>`).join('')}</tr>`;
    document.getElementById('customer-revenue-rows').innerHTML = customerPage.items.map(([name, total]) => {
      const monthValues = allCustomerMonthValues.get(nameKey(name)) || new Map();
      return `<tr><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${formatMetric(total, customerMetric)}</td>${customerMonthsAll.map((month) => `<td class="numeric">${formatMetric(monthValues.get(month) || 0, customerMetric)}</td>`).join('')}</tr>`;
    }).join('') || `<tr><td colspan="${customerMonthsAll.length + 2}" class="empty-cell">No customer sales match this selection.</td></tr>`;
    document.getElementById('customer-revenue-total').innerHTML = customerPage.items.length ? `<tr><th>Page total</th><th class="numeric">${formatMetric(customerPage.items.reduce((sum, [, value]) => sum + value, 0), customerMetric)}</th>${customerMonthsAll.map((month) => `<th class="numeric">${formatMetric(customerPage.items.reduce((sum, [name]) => sum + (allCustomerMonthValues.get(nameKey(name))?.get(month) || 0), 0), customerMetric)}</th>`).join('')}</tr>` : '';
    const states = stateSales(records).sort((a, b) => b[geographyMetric] - a[geographyMetric]);
    const stateRevenue = states.reduce((sum, state) => sum + state.revenue, 0);
    const stateQuantity = states.reduce((sum, state) => sum + state.quantity, 0);
    const monthlyStateHead = document.getElementById('state-sales-head');
    document.querySelector('#geography h2').textContent = `Statewise ${metricHeadingLabel(geographyMetric)}`;
    document.querySelector('#geography .state-chart-card h3').textContent = `${metricHeadingLabel(geographyMetric)} contribution`;
    document.querySelector('#geography .state-chart-card .customer-chart-heading span').textContent = `Share of total ${geographyLabel.toLowerCase()}`;
    document.querySelector('#geography .state-pie-wrap canvas').setAttribute('aria-label', `Pie chart showing ${geographyLabel.toLowerCase()} contribution by state`);
    document.querySelector('#geography .state-sales-table').setAttribute('aria-label', `Monthly state ${geographyLabel.toLowerCase()}`);
    const stateMetricTotal = states.reduce((sum, state) => sum + state[geographyMetric], 0);
    render('state-chart', { type: 'pie', data: { labels: states.map((state) => state.name), datasets: [{ data: states.map((state) => state[geographyMetric]), backgroundColor: states.map((state, index) => palette[index % palette.length]), borderColor: '#fff', borderWidth: 3, hoverOffset: 5 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => ` ${context.label}: ${formatMetric(context.parsed, geographyMetric)} (${stateMetricTotal ? (context.parsed / stateMetricTotal * 100).toFixed(1) : '0.0'}%)` } } } } });
    if (monthlyStateHead) {
      const stateMonths = monthData.map(([month]) => month);
      const stateMonthValues = new Map();
      const stateMonthTotals = new Map(stateMonths.map((month) => [month, 0]));
      for (const record of records) {
        if (!record.state || !record.month) continue;
        const stateKey = nameKey(record.state);
        if (!stateMonthValues.has(stateKey)) stateMonthValues.set(stateKey, new Map());
        const value = Number(record[geographyMetric]) || 0;
        const monthValues = stateMonthValues.get(stateKey);
        monthValues.set(record.month, (monthValues.get(record.month) || 0) + value);
        stateMonthTotals.set(record.month, (stateMonthTotals.get(record.month) || 0) + value);
      }
      monthlyStateHead.innerHTML = `<tr><th>State</th><th class="numeric">Total ${geographyLabel.toLowerCase()}</th>${stateMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
      document.getElementById('state-sales-rows').innerHTML = states.map((state) => {
        const monthValues = stateMonthValues.get(nameKey(state.name)) || new Map();
        return `<tr><td><span class="state-name"><i style="--state-color:${palette[states.indexOf(state) % palette.length]}"></i>${escapeHtml(state.name)}</span></td><td class="numeric amount-cell">${formatMetric(state[geographyMetric], geographyMetric)}</td>${stateMonths.map((month) => `<td class="numeric amount-cell">${formatMetric(monthValues.get(month) || 0, geographyMetric)}</td>`).join('')}</tr>`;
      }).join('') || `<tr><td colspan="${stateMonths.length + 2}" class="empty-cell">No state sales match this selection.</td></tr>`;
      document.getElementById('state-sales-total').innerHTML = states.length ? `<tr><th>Total</th><th class="numeric">${formatMetric(stateMetricTotal, geographyMetric)}</th>${stateMonths.map((month) => `<th class="numeric">${formatMetric(stateMonthTotals.get(month) || 0, geographyMetric)}</th>`).join('')}</tr>` : '';
    } else {
      document.getElementById('state-sales-rows').innerHTML = states.map((state, index) => `<tr><td><span class="state-name"><i style="--state-color:${palette[index % palette.length]}"></i>${escapeHtml(state.name)}</span></td><td class="numeric amount-cell">${inr(state.revenue)}</td><td class="numeric">${state.quantity.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td><td class="numeric"><span class="share-pill">${stateRevenue ? (state.revenue / stateRevenue * 100).toFixed(1) : '0.0'}%</span></td></tr>`).join('') || '<tr><td colspan="4" class="empty-cell">No state sales match this selection.</td></tr>';
      document.getElementById('state-sales-total').innerHTML = states.length ? `<tr><th>Total</th><th class="numeric">${inr(stateRevenue)}</th><th class="numeric">${stateQuantity.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</th><th class="numeric">${stateRevenue ? '100.0%' : '0.0%'}</th></tr>` : '';
    }
    const monthlyTeamHead = document.getElementById('team-sales-head');
    document.querySelector('#team h2').textContent = `Salesperson ${metricHeadingLabel(teamMetric)}`;
    document.querySelector('#team .team-sales-table').setAttribute('aria-label', `Monthly salesperson ${teamLabel.toLowerCase()}`);
    document.getElementById('salesperson-chart').setAttribute('aria-label', `Salesperson ${teamLabel.toLowerCase()} chart`);
    const people = pageEntries(aggregate(records.filter((record) => record.salesperson), 'salesperson', teamMetric), 'salespeople').items;
    render('salesperson-chart', { type: 'bar', data: { labels: people.map(([name]) => name), datasets: [{ label: teamLabel, data: people.map(([, value]) => value), backgroundColor: teamMetric === 'quantity' ? '#477cf0' : '#12a69a', borderRadius: 4 }] }, options: { ...baseOptions(), plugins: { ...baseOptions().plugins, legend: { display: false } } } });
    if (monthlyTeamHead) {
      const teamMonths = monthData.map(([month]) => month);
      const teamRows = aggregate(records.filter((record) => record.salesperson), 'salesperson', teamMetric);
      const teamMonthValues = new Map();
      const teamMonthTotals = new Map(teamMonths.map((month) => [month, 0]));
      for (const record of records) {
        if (!record.salesperson || !record.month) continue;
        const salespersonKey = nameKey(record.salesperson);
        if (!teamMonthValues.has(salespersonKey)) teamMonthValues.set(salespersonKey, new Map());
        const value = Number(record[teamMetric]) || 0;
        const monthValues = teamMonthValues.get(salespersonKey);
        monthValues.set(record.month, (monthValues.get(record.month) || 0) + value);
        teamMonthTotals.set(record.month, (teamMonthTotals.get(record.month) || 0) + value);
      }
      document.querySelector('#team .panel-note').textContent = `MONTHLY ${teamLabel.toUpperCase()} BY SALESPERSON`;
      monthlyTeamHead.innerHTML = `<tr><th>Salesperson</th><th class="numeric">Total ${teamLabel.toLowerCase()}</th>${teamMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
      document.getElementById('team-sales-rows').innerHTML = teamRows.map(([name, total]) => {
        const monthValues = teamMonthValues.get(nameKey(name)) || new Map();
        return `<tr><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${formatMetric(total, teamMetric)}</td>${teamMonths.map((month) => `<td class="numeric amount-cell">${formatMetric(monthValues.get(month) || 0, teamMetric)}</td>`).join('')}</tr>`;
      }).join('') || `<tr><td colspan="${teamMonths.length + 2}" class="empty-cell">No salesperson sales match this selection.</td></tr>`;
      document.getElementById('team-sales-total').innerHTML = teamRows.length ? `<tr><th>Total</th><th class="numeric">${formatMetric(teamRows.reduce((sum, [, value]) => sum + value, 0), teamMetric)}</th>${teamMonths.map((month) => `<th class="numeric">${formatMetric(teamMonthTotals.get(month) || 0, teamMetric)}</th>`).join('')}</tr>` : '';
    }
    const cityMonthSelect = document.getElementById('city-month-filter');
    if (cityMonthSelect) {
      if (!monthData.some(([month]) => month === selectedCityMonth)) selectedCityMonth = '';
      cityMonthSelect.innerHTML = '<option value="">All months</option>' + monthData.map(([month]) => `<option value="${escapeHtml(month)}">${escapeHtml(month)}</option>`).join('');
      cityMonthSelect.value = selectedCityMonth;
      if (!cityMonthFilterBound) {
        cityMonthSelect.addEventListener('change', () => {
          selectedCityMonth = cityMonthSelect.value;
          chartPageIndexes.cities = 0;
          update(currentRecords);
        });
        cityMonthFilterBound = true;
      }
    }
    const cityRecords = records.filter((record) => record.city && (!selectedCityMonth || record.month === selectedCityMonth));
    const cityPage = pageEntries(aggregate(cityRecords, 'city', cityMetric), 'cities');
    const cityTotal = records.filter((record) => !selectedCityMonth || record.month === selectedCityMonth).reduce((sum, row) => sum + (Number(row[cityMetric]) || 0), 0);
    const monthlyCityHead = document.getElementById('city-sales-head');
    document.querySelector('#cities h2').textContent = `Cities by ${metricHeadingLabel(cityMetric)}`;
    document.querySelector('#cities .city-sales-table').setAttribute('aria-label', `Monthly city ${cityLabel.toLowerCase()}`);
    document.getElementById('city-list').innerHTML = cityPage.items.map(([name, value], i) => `<div class="rank-row"><span class="rank-index">${cityPage.offset + i + 1}</span><span class="rank-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span><span class="rank-value">${formatMetric(value, cityMetric)}<small class="rank-share">${cityTotal ? (value / cityTotal * 100).toFixed(1) : '0.0'}% of selected ${cityLabel.toLowerCase()}</small></span></div>`).join('') || '<div class="empty-cell">No city data</div>';
    if (monthlyCityHead) {
      const cityMonths = monthData.map(([month]) => month);
      const cityRows = aggregate(records.filter((record) => record.city), 'city', cityMetric);
      const cityMonthValues = new Map();
      const cityMonthTotals = new Map(cityMonths.map((month) => [month, 0]));
      for (const record of records) {
        if (!record.city || !record.month) continue;
        const cityKey = nameKey(record.city);
        if (!cityMonthValues.has(cityKey)) cityMonthValues.set(cityKey, new Map());
        const value = Number(record[cityMetric]) || 0;
        const monthValues = cityMonthValues.get(cityKey);
        monthValues.set(record.month, (monthValues.get(record.month) || 0) + value);
        cityMonthTotals.set(record.month, (cityMonthTotals.get(record.month) || 0) + value);
      }
      monthlyCityHead.innerHTML = `<tr><th>City</th><th class="numeric">Total ${cityLabel.toLowerCase()}</th>${cityMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
      document.getElementById('city-sales-rows').innerHTML = cityRows.map(([name, total]) => {
        const monthValues = cityMonthValues.get(nameKey(name)) || new Map();
        return `<tr><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${formatMetric(total, cityMetric)}</td>${cityMonths.map((month) => `<td class="numeric amount-cell">${formatMetric(monthValues.get(month) || 0, cityMetric)}</td>`).join('')}</tr>`;
      }).join('') || `<tr><td colspan="${cityMonths.length + 2}" class="empty-cell">No city sales match this selection.</td></tr>`;
      document.getElementById('city-sales-total').innerHTML = cityRows.length ? `<tr><th>Total</th><th class="numeric">${formatMetric(cityRows.reduce((sum, [, value]) => sum + value, 0), cityMetric)}</th>${cityMonths.map((month) => `<th class="numeric">${formatMetric(cityMonthTotals.get(month) || 0, cityMetric)}</th>`).join('')}</tr>` : '';
    }
  }
  function escapeHtml(text) { return String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
  window.DashboardCharts = { update, aggregate, monthlySales, customerMonthSales, stateSales, sortMonths: (entries) => [...entries].sort(monthSort), changePage };
})();

