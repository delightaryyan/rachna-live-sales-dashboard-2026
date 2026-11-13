(() => {
  const palette = ['#12a69a', '#477cf0', '#8e70db', '#f0a64d', '#e46d80', '#55a7cf', '#7bb866', '#d37ab5', '#9aafc7', '#dbbd55'];
  const charts = {};
  const chartPageIndexes = {};
  const pageSize = 10;
  const inr = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  const compact = (value) => new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(value || 0);
  function aggregate(records, key, metric = 'revenue') {
    const map = new Map();
    for (const record of records) {
      const name = record[key] || 'Unspecified';
      map.set(name, (map.get(name) || 0) + (Number(record[metric]) || 0));
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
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
  function pageEntries(entries, key) {
    const total = entries.length;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(chartPageIndexes[key] || 0, pageCount - 1);
    chartPageIndexes[key] = page;
    const start = page * pageSize;
    const pager = document.querySelector(`[data-chart-pager="${key}"]`);
    if (pager) {
      pager.querySelector('span').textContent = total ? `${start + 1}–${Math.min(start + pageSize, total)} of ${total}` : '0 of 0';
      pager.querySelector('[data-step="-1"]').disabled = page === 0;
      pager.querySelector('[data-step="1"]').disabled = page >= pageCount - 1;
    }
    return { items: entries.slice(start, start + pageSize), offset: start };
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
  function update(records) {
    const monthValues = aggregate(records.filter((record) => record.month), 'month');
    const monthData = monthValues.sort(monthSort);
    const growth = monthData.map((item, index) => index === 0 || !monthData[index - 1][1] ? null : ((item[1] - monthData[index - 1][1]) / Math.abs(monthData[index - 1][1])) * 100);
    render('trend-chart', { type: 'bar', data: { labels: monthData.map(([name]) => name), datasets: [{ type: 'bar', label: 'Sales revenue', data: monthData.map(([, value]) => value), backgroundColor: '#12a69a', hoverBackgroundColor: '#0d9288', borderRadius: 5, maxBarThickness: 38, yAxisID: 'y' }, { type: 'line', label: 'Monthly growth', data: growth, borderColor: '#9aadd3', backgroundColor: '#9aadd3', borderDash: [5, 4], pointRadius: 3, pointBackgroundColor: '#fff', pointBorderWidth: 2, tension: .3, yAxisID: 'growth' }] }, options: { ...baseOptions(), interaction: { mode: 'index', intersect: false }, scales: { ...baseOptions().scales, growth: { position: 'right', grid: { display: false }, border: { display: false }, ticks: { color: '#a1aec3', font: { family: 'DM Sans', size: 9 }, callback: (v) => `${v}%` } } }, plugins: { ...baseOptions().plugins, tooltip: { ...baseOptions().plugins.tooltip, callbacks: { label: (c) => c.dataset.yAxisID === 'growth' ? ` Growth ${c.parsed.y === null ? '—' : `${c.parsed.y.toFixed(1)}%`}` : ` Sales ${inr(c.parsed.y)}` } } } } });

    const productRecords = records.filter((record) => record.product);
    const productPage = pageEntries(aggregate(productRecords, 'product'), 'products');
    const topProducts = productPage.items.reverse();
    const productQuantity = Object.fromEntries(aggregate(productRecords, 'product', 'quantity'));
    render('product-chart', { type: 'bar', data: { labels: topProducts.map(([name]) => name), datasets: [{ label: 'Revenue', data: topProducts.map(([, value]) => value), backgroundColor: '#ccebe6', borderRadius: 4, maxBarThickness: 15, xAxisID: 'x' }, { label: 'Quantity', data: topProducts.map(([name]) => productQuantity[name] || 0), backgroundColor: '#477cf0', borderRadius: 4, maxBarThickness: 7, xAxisID: 'xQty' }] }, options: { ...baseOptions('y'), plugins: { ...baseOptions('y').plugins, tooltip: { ...baseOptions('y').plugins.tooltip, callbacks: { label: (c) => c.dataset.label === 'Quantity' ? ` Quantity ${Number(c.parsed.x || 0).toLocaleString('en-IN')}` : ` Revenue ${inr(c.parsed.x)}` } } }, scales: { ...horizontalAxes(), xQty: { type: 'linear', position: 'top', beginAtZero: true, grid: { display: false }, border: { display: false }, ticks: { color: '#9aa5b2', font: { family: 'DM Sans', size: 9 }, callback: compact } } } } });

    const categories = pageEntries(aggregate(records.filter((record) => record.category), 'category'), 'categories').items;
    render('category-chart', { type: 'doughnut', data: { labels: categories.map(([name]) => name), datasets: [{ data: categories.map(([, value]) => value), backgroundColor: palette, borderWidth: 3, borderColor: '#fff', hoverOffset: 4 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '70%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.label}: ${inr(c.parsed)}` } } } } });
    document.getElementById('category-legend').innerHTML = categories.map(([name, value], i) => `<div class="category-item"><i style="background:${palette[i]}"></i><span title="${escapeHtml(name)}">${escapeHtml(name)}</span><strong>${compact(value)}</strong></div>`).join('') || '<span class="category-item">No category data</span>';

    const customers = pageEntries(aggregate(records.filter((record) => record.customer), 'customer'), 'customers').items.reverse();
    const selectedRevenue = records.reduce((sum, row) => sum + (Number(row.revenue) || 0), 0);
    render('customer-chart', { type: 'bar', data: { labels: customers.map(([name]) => name), datasets: [{ label: 'Revenue', data: customers.map(([, value]) => value), backgroundColor: '#477cf0', borderRadius: 4, maxBarThickness: 15 }] }, options: { ...baseOptions('y'), plugins: { ...baseOptions('y').plugins, tooltip: { ...baseOptions('y').plugins.tooltip, callbacks: { label: (c) => ` Revenue ${inr(c.parsed.x)} (${selectedRevenue ? (c.parsed.x / selectedRevenue * 100).toFixed(1) : '0.0'}% of selected sales)` } } }, scales: horizontalAxes() } });
    const states = pageEntries(aggregate(records.filter((record) => record.state), 'state'), 'states').items.reverse();
    render('state-chart', { type: 'bar', data: { labels: states.map(([name]) => name), datasets: [{ label: 'Revenue', data: states.map(([, value]) => value), backgroundColor: '#7d9df3', borderRadius: 4, maxBarThickness: 17 }] }, options: { ...baseOptions('y'), scales: horizontalAxes() } });
    const people = pageEntries(aggregate(records.filter((record) => record.salesperson), 'salesperson'), 'salespeople').items;
    const quantity = Object.fromEntries(aggregate(records, 'salesperson', 'quantity'));
    render('salesperson-chart', { type: 'bar', data: { labels: people.map(([name]) => name), datasets: [{ label: 'Revenue', data: people.map(([, value]) => value), backgroundColor: '#12a69a', borderRadius: 4, yAxisID: 'y' }, { label: 'Quantity', data: people.map(([name]) => quantity[name] || 0), backgroundColor: '#477cf0', borderRadius: 4, yAxisID: 'qty' }] }, options: { ...baseOptions(), scales: { ...baseOptions().scales, qty: { position: 'right', beginAtZero: true, grid: { display: false }, border: { display: false }, ticks: { color: '#9aa5b2', font: { family: 'DM Sans', size: 10 }, callback: compact } } }, plugins: { ...baseOptions().plugins, legend: { display: true, position: 'bottom', labels: { boxWidth: 8, boxHeight: 8, color: '#8794a5', font: { family: 'DM Sans', size: 10 }, usePointStyle: true, pointStyle: 'circle' } } } } });
    const cityPage = pageEntries(aggregate(records.filter((record) => record.city), 'city'), 'cities'); const total = records.reduce((sum, row) => sum + (Number(row.revenue) || 0), 0);
    document.getElementById('city-list').innerHTML = cityPage.items.map(([name, value], i) => `<div class="rank-row"><span class="rank-index">${cityPage.offset + i + 1}</span><span class="rank-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span><span class="rank-value">${inr(value)}<small class="rank-share">${total ? (value / total * 100).toFixed(1) : '0.0'}% of selected sales</small></span></div>`).join('') || '<div class="empty-cell">No city data</div>';
  }
  function escapeHtml(text) { return String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
  window.DashboardCharts = { update, aggregate, sortMonths: (entries) => [...entries].sort(monthSort), changePage };
})();

