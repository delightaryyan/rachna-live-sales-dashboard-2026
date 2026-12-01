(() => {
  const palette = ['#12a69a', '#477cf0', '#8e70db', '#f0a64d', '#e46d80', '#55a7cf', '#7bb866', '#d37ab5', '#9aafc7', '#dbbd55'];
  const charts = {};
  const chartPageIndexes = {};
  const pageSize = 10;
  let selectedCityMonth = '';
  let currentRecords = [];
  let cityMonthFilterBound = false;
  let categoryRankBy = 'overall';
  let categoryRankMonth = '';
  let customerRankBy = 'overall';
  let customerRankMonth = '';
  document.addEventListener('change', (event) => {
    const rankSelect = event.target.closest('[data-revenue-rank-by]');
    const monthSelect = event.target.closest('[data-revenue-rank-month]');
    if (!rankSelect && !monthSelect) return;
    const select = rankSelect || monthSelect;
    const key = select.dataset.revenueRankBy || select.dataset.revenueRankMonth;
    const container = document.querySelector(`[data-revenue-controls="${key}"]`);
    const mode = container.querySelector('[data-revenue-rank-by]').value;
    const month = container.querySelector('[data-revenue-rank-month]');
    month.disabled = mode === 'overall';
    container.querySelector('[data-revenue-sort-apply]').textContent = mode === 'overall' ? 'Sort by total revenue' : 'Sort by selected month revenue';
    if (key === 'category') {
      categoryRankBy = mode;
      categoryRankMonth = month.value || monthlySales(currentRecords).at(-1)?.[0] || '';
    } else {
      customerRankBy = mode;
      customerRankMonth = month.value || monthlySales(currentRecords).at(-1)?.[0] || '';
      chartPageIndexes.customers = 0;
      chartPageIndexes['top-customers'] = 0;
      chartPageIndexes['customer-trends'] = 0;
    }
    update(currentRecords);
  });
  document.addEventListener('click', (event) => {
    const applyButton = event.target.closest('[data-revenue-sort-apply]');
    if (!applyButton) return;
    const key = applyButton.dataset.revenueSortApply;
    const controls = applyButton.closest('[data-revenue-controls]');
    const mode = controls.querySelector('[data-revenue-rank-by]').value;
    const month = controls.querySelector('[data-revenue-rank-month]').value;
    if (key === 'category') {
      categoryRankBy = mode;
      categoryRankMonth = month || monthlySales(currentRecords).at(-1)?.[0] || '';
    } else {
      customerRankBy = mode;
      customerRankMonth = month || monthlySales(currentRecords).at(-1)?.[0] || '';
      chartPageIndexes.customers = 0;
      chartPageIndexes['top-customers'] = 0;
      chartPageIndexes['customer-trends'] = 0;
    }
    update(currentRecords);
  });
  const inr = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  const compact = (value) => new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(value || 0);
  const nameKey = (value) => String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN');
  const preferredName = (current, candidate) => /^[A-Z]/.test(current) || !/^[A-Z]/.test(candidate) ? current : candidate;
  const stateKey = (value) => String(value ?? '').trim().toLocaleLowerCase('en-IN').replace(/[^a-z0-9]/g, '');
  const canonicalStates = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
    'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
    'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
    'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
    'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
    'Dadra & Nagar Haveli and Daman & Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh',
    'Lakshadweep', 'Puducherry'
  ];
  const statesByKey = new Map(canonicalStates.map((name) => [stateKey(name), name]));
  const stateAliases = new Map([
    ['newdelhi', 'delhi'],
    ['nctofdelhi', 'delhi'],
    ['orissa', 'odisha'],
    ['uttaranchal', 'uttarakhand'],
    ['pondicherry', 'puducherry'],
    ['dadraandnagarhaveli', stateKey('Dadra & Nagar Haveli and Daman & Diu')],
    ['damananddiu', stateKey('Dadra & Nagar Haveli and Daman & Diu')],
    ['dadraandnagarhavelianddamananddiu', stateKey('Dadra & Nagar Haveli and Daman & Diu')]
  ]);
  function canonicalState(value) {
    const key = stateKey(value);
    return statesByKey.get(stateAliases.get(key) || key) || null;
  }
  function aggregate(records, key, metric = 'revenue') {
    const map = new Map();
    for (const record of records) {
      const name = String(record[key] || 'Unspecified').trim().replace(/\s+/g, ' ');
      const keyName = nameKey(name);
      const current = map.get(keyName) || { name, value: 0 };
      current.name = preferredName(current.name, name);
      current.value += Number(record[metric]) || 0;
      map.set(keyName, current);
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
      const stateName = canonicalState(record.state);
      if (!stateName) continue;
      const stateKey = nameKey(stateName);
      const state = states.get(stateKey) || { name: stateName, revenue: 0, quantity: 0 };
      state.name = preferredName(state.name, stateName);
      state.revenue += Number(record.revenue) || 0;
      state.quantity += Number(record.quantity) || 0;
      states.set(stateKey, state);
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
      const range = total ? `${start + 1}–${Math.min(start + size, total)} of ${total}` : '0 of 0';
      pager.querySelector('span').textContent = key === 'customer-trends' && total ? `${range} customers` : range;
      if (key === 'customer-trends') pager.setAttribute('aria-label', `Monthly customer trends, ${range} customers`);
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
  function graphHost(parent, id, className = 'showgraph-svg-chart') {
    const wrapper = typeof parent === 'string' ? (document.getElementById(parent) || document.querySelector(parent)) : document.getElementById(parent);
    if (!wrapper) return null;
    const isCanvas = wrapper instanceof HTMLCanvasElement;
    let host = document.getElementById(id);
    if (!host) {
      host = document.createElement('div');
      host.id = id;
      host.className = className;
    }
    if (isCanvas) wrapper.insertAdjacentElement('afterend', host);
    else if (!host.parentElement) wrapper.append(host);
    return host;
  }
  function bindChartTooltip(host) {
    if(!host)return;
    host.style.position='relative';
    const tooltip=document.createElement('div');tooltip.className='showgraph-data-tooltip';tooltip.hidden=true;
    const title=document.createElement('strong'),value=document.createElement('span');tooltip.append(title,value);host.append(tooltip);
    const show=(event,mark)=>{
      title.textContent=mark.dataset.tooltipTitle||'';value.textContent=mark.dataset.tooltipValue||'';tooltip.hidden=false;
      const rect=host.getBoundingClientRect();const x=event.clientX-rect.left+14;const y=event.clientY-rect.top+14;
      tooltip.style.left=`${Math.max(8,Math.min(rect.width-tooltip.offsetWidth-8,x))}px`;
      tooltip.style.top=`${Math.max(8,Math.min(rect.height-tooltip.offsetHeight-8,y))}px`;
    };
    host.querySelectorAll('[data-chart-tooltip]').forEach((mark)=>{
      mark.querySelector('title')?.remove();
      mark.addEventListener('pointerenter',(event)=>show(event,mark));
      mark.addEventListener('pointermove',(event)=>show(event,mark));
      mark.addEventListener('pointerleave',()=>{tooltip.hidden=true;});
      mark.addEventListener('focus',()=>{title.textContent=mark.dataset.tooltipTitle||'';value.textContent=mark.dataset.tooltipValue||'';tooltip.hidden=false;});
      mark.addEventListener('blur',()=>{tooltip.hidden=true;});
    });
  }
  function renderBarGraph(parent, id, entries, formatter, label) {
    const host = graphHost(parent, id);
    if (!host) return;
    const values = entries.map(([, value]) => Number(value) || 0);
    const max = Math.max(1, ...values.map((value) => Math.abs(value)));
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', label);
    host.innerHTML = entries.length ? entries.map(([name, value], index) => {
      const width = Math.max(0, Number(value) || 0) / max * 100;
      return `<div class="showgraph-bar-row" role="listitem"><div class="showgraph-bar-label"><span title="${escapeHtml(name)}">${escapeHtml(name)}</span><strong>${formatter(value)}</strong></div><div class="showgraph-bar-track"><i style="width:${width}%;--bar-color:${palette[index % palette.length]}"></i></div></div>`;
    }).join('') : '<div class="empty-cell">No data for this selection.</div>';
  }
  function renderMonthlyGraph(parent, id, entries, formatter, label) {
    const host = graphHost(parent, id, 'showgraph-monthly-graph');
    if (!host) return;
    host.setAttribute('role', 'img'); host.setAttribute('aria-label', label);
    if (!entries.length) { host.innerHTML = '<div class="empty-cell">No monthly data for this selection.</div>'; return; }
    const width = 900, height = 420, left = 70, right = 22, top = 26, bottom = 60;
    const max = Math.max(1, ...entries.map(([, value]) => Number(value) || 0));
    const plotW = width - left - right, plotH = height - top - bottom;
    const x = (index) => left + (entries.length < 2 ? plotW/2 : index*plotW/(entries.length-1));
    const y = (value) => top + plotH - (Number(value||0)/max)*plotH;
    const grid = [0,.25,.5,.75,1].map((step)=>{const gy=top+plotH*(1-step);return `<line x1="${left}" y1="${gy}" x2="${width-right}" y2="${gy}" stroke="#e8efef"/><text x="${left-12}" y="${gy+4}" text-anchor="end" fill="#91a0ae" font-size="11">${escapeHtml(formatter(max*step))}</text>`;}).join('');
    const coords=entries.map(([,value],i)=>`${x(i)},${y(value)}`);
    const area=`${left},${top+plotH} ${coords.join(' ')} ${x(entries.length-1)},${top+plotH}`;
    const points=entries.map(([month,value],i)=>`<circle tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(month)}" data-tooltip-value="${escapeHtml(formatter(value))}" cx="${x(i)}" cy="${y(value)}" r="6" fill="#fff" stroke="#118f84" stroke-width="3"><title>${escapeHtml(month)}: ${escapeHtml(formatter(value))}</title></circle>`).join('');
    const labels=entries.map(([month],i)=>`<text x="${x(i)}" y="${height-15}" text-anchor="middle" fill="#8291a2" font-size="11">${escapeHtml(month)}</text>`).join('');
    host.innerHTML=`<div class="showgraph-monthly-key"><span><i></i>${escapeHtml(label)} trend</span><span>Hover a point for the exact value</span></div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)} trend by month"><defs><linearGradient id="monthly-area-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#16a394" stop-opacity=".28"/><stop offset="100%" stop-color="#16a394" stop-opacity=".015"/></linearGradient></defs>${grid}<polygon points="${area}" fill="url(#monthly-area-fill)"/><polyline points="${coords.join(' ')}" fill="none" stroke="#138f84" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${points}${labels}</svg>`;
    bindChartTooltip(host);
  }
  function renderDonutGraph(parent, id, entries, formatter, label, displayedTotal = null, totalCaption = 'STATE TOTAL') {
    const host = graphHost(parent, id, 'showgraph-donut-graph');
    if (!host) return;
    host.setAttribute('role', 'img'); host.setAttribute('aria-label', label);
    const entriesTotal = entries.reduce((sum, [, value]) => sum + Math.max(0, Number(value)||0), 0);
    const total = displayedTotal === null ? entriesTotal : displayedTotal;
    if (!entries.length || !entriesTotal || !total) { host.innerHTML = '<div class="empty-cell">No state contribution data for this selection.</div>'; return; }
    const cx=130, cy=130, radius=91, stroke=31; let angle=-90;
    const arcs=entries.map(([name,value],i) => { const fraction=Math.max(0,Number(value)||0)/total; const sweep=fraction*359.99; const start=angle*Math.PI/180, end=(angle+sweep)*Math.PI/180; angle+=sweep;
      const x1=cx+radius*Math.cos(start), y1=cy+radius*Math.sin(start), x2=cx+radius*Math.cos(end), y2=cy+radius*Math.sin(end);
      return `<path tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(name)}" data-tooltip-value="${escapeHtml(formatter(value))} · ${ (fraction*100).toFixed(1)}% of state-attributed sales" d="M ${x1} ${y1} A ${radius} ${radius} 0 ${sweep>180?1:0} 1 ${x2} ${y2}" fill="none" stroke="${palette[i%palette.length]}" stroke-width="${stroke}" stroke-linecap="round"><title>${escapeHtml(name)}: ${escapeHtml(formatter(value))}</title></path>`;
    }).join('');
    host.innerHTML=`<svg class="showgraph-donut" viewBox="0 0 260 260" role="img" aria-label="${escapeHtml(label)}"><circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="#edf2f5" stroke-width="${stroke}"/>${arcs}<text x="${cx}" y="${cy-3}" text-anchor="middle" class="donut-total">${escapeHtml(compact(total))}</text><text x="${cx}" y="${cy+19}" text-anchor="middle" class="donut-caption">${escapeHtml(totalCaption)}</text></svg>`;
    bindChartTooltip(host);
  }
  function renderCustomerBars(parent, id, entries, formatter, label, totalValue = null) {
    const host = graphHost(parent, id, 'showgraph-customer-bars');
    if (!host) return;
    host.setAttribute('role', 'list');
    host.setAttribute('aria-label', label);
    if (!entries.length) {
      host.innerHTML = '<div class="empty-cell">No customer data for this selection.</div>';
      return;
    }
    const max = Math.max(1, ...entries.map(([, value]) => Number(value) || 0));
    const total = totalValue === null ? entries.reduce((sum, [, value]) => sum + (Number(value) || 0), 0) : Number(totalValue) || 0;
    const metricLabel = label.replace(/^top customers by\s+/i, '').toLowerCase();
    const rows = entries.map(([name, value], index) => {
      const amount = Math.max(0, Number(value) || 0);
      const share = total ? amount / total * 100 : 0;
      const color = palette[index % palette.length];
      return `<div class="customer-bar-row" role="listitem" tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(name)}" data-tooltip-value="${escapeHtml(formatter(value))} · ${share.toFixed(1)}% of total ${escapeHtml(metricLabel)}"><span class="customer-bar-rank">${String(index + 1).padStart(2, '0')}</span><div class="customer-bar-main"><div class="customer-bar-label"><strong title="${escapeHtml(name)}">${escapeHtml(name)}</strong><span>${escapeHtml(formatter(value))}</span></div><div class="customer-bar-track"><i style="width:${amount / max * 100}%;--bar-color:${color}"></i></div></div><span class="customer-bar-share">${share.toFixed(1)}%</span></div>`;
    }).join('');
    host.innerHTML = `<div class="customer-chart-caption"><span>Ranked by ${escapeHtml(metricLabel)}</span><span>Share of total ${escapeHtml(metricLabel)}</span></div><div class="customer-bar-list">${rows}</div>`;
    bindChartTooltip(host);
  }
  function renderRankingGraph(parent,id,entries,formatter,label,kind='rank') {
    const host=graphHost(parent,id,`showgraph-ranking-graph showgraph-${kind}-graph`); if(!host)return;
    host.setAttribute('role','img'); host.setAttribute('aria-label',label);
    const max=Math.max(1,...entries.map(([,v])=>Number(v)||0));
    host.innerHTML=entries.length?entries.map(([name,value],i)=>`<div class="showgraph-ranking-row" title="${escapeHtml(name)}: ${escapeHtml(formatter(value))}"><span class="showgraph-ranking-index">${String(i+1).padStart(2,'0')}</span><div class="showgraph-ranking-main"><div class="showgraph-ranking-label"><span title="${escapeHtml(name)}">${escapeHtml(name)}</span>${kind==='customer'?'':`<strong>${escapeHtml(formatter(value))}</strong>`}</div><div class="showgraph-ranking-track ${kind==='customer'?'lollipop-track':''}"><i style="width:${Math.max(0,Number(value)||0)/max*100}%;--rank-color:${palette[i%palette.length]}"></i>${kind==='customer'?`<b style="left:${Math.max(0,Number(value)||0)/max*100}%;--rank-color:${palette[i%palette.length]}"></b>`:''}</div></div></div>`).join(''):'<div class="empty-cell">No matching data for this selection.</div>';
  }
  function renderProductColumns(parent,id,entries,formatter,label,axisFormatter) {
    const host=graphHost(parent,id,'showgraph-product-columns'); if(!host)return;
    host.setAttribute('role','img'); host.setAttribute('aria-label',label);
    if(!entries.length){host.innerHTML='<div class="empty-cell">No product sales for this selection.</div>';return;}
    const width=1100,height=440,left=72,right=28,top=28,bottom=92,plotWidth=width-left-right,plotHeight=height-top-bottom,slot=plotWidth/entries.length,barWidth=Math.min(62,slot*.58);
    const max=Math.max(1,...entries.map(([,value])=>Number(value)||0));
    const y=(value)=>top+plotHeight-(Number(value||0)/max)*plotHeight;
    const grid=[0,.25,.5,.75,1].map((step)=>{const gy=top+plotHeight*(1-step);return `<line x1="${left}" y1="${gy}" x2="${width-right}" y2="${gy}" stroke="#e6edf1"/><text x="${left-12}" y="${gy+4}" text-anchor="end" fill="#8797a7" font-size="12">${escapeHtml(axisFormatter(max*step))}</text>`;}).join('');
    const columns=entries.map(([name,value],index)=>{const x=left+index*slot+(slot-barWidth)/2,barTop=y(value),barHeight=top+plotHeight-barTop,labelText=name.length>12?`${name.slice(0,11)}…`:name;return `<g tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(name)}" data-tooltip-value="${escapeHtml(formatter(value))}"><title>${escapeHtml(name)}: ${escapeHtml(formatter(value))}</title><rect x="${x-5}" y="${top}" width="${barWidth+10}" height="${plotHeight}" rx="12" fill="#f4f7f8"/><rect class="product-column-bar" x="${x}" y="${barTop}" width="${barWidth}" height="${Math.max(2,barHeight)}" rx="9" fill="url(#product-column-${index})"/><defs><linearGradient id="product-column-${index}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="${index===0?'#0e9f90':palette[index%palette.length]}"/><stop offset="100%" stop-color="${index===0?'#52c7b4':'#b8e8df'}"/></linearGradient></defs><text x="${x+barWidth/2}" y="${height-48}" text-anchor="middle" fill="#526a7f" font-size="12" font-weight="${index===0?'700':'500'}">${escapeHtml(labelText)}</text></g>`;}).join('');
    host.innerHTML=`<div class="showgraph-product-chart-caption"><span class="chart-swatch"></span>${escapeHtml(label)} per product</div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)} by product">${grid}${columns}</svg>`;
    bindChartTooltip(host);
  }
  function wrapSvgLabel(value,maxWidth,fontSize) {
    const maxChars=Math.max(1,Math.floor(maxWidth/(fontSize*.58)));
    const words=String(value).trim().split(/\s+/).flatMap((word)=>{
      if(word.length<=maxChars)return [word];
      return word.match(new RegExp(`.{1,${maxChars}}`,'g'))||[word];
    });
    const lines=[];
    for(const word of words){
      const current=lines[lines.length-1];
      if(current&&current.length+word.length+1<=maxChars)lines[lines.length-1]=`${current} ${word}`;
      else lines.push(word);
    }
    return lines;
  }
  function renderSalespersonColumns(parent,id,entries,formatter,label) {
    const host=graphHost(parent,id,'showgraph-salesperson-columns'); if(!host)return;
    host.setAttribute('role','img'); host.setAttribute('aria-label',label);
    if(!entries.length){host.innerHTML='<div class="empty-cell">No salesperson data for this selection.</div>';return;}
    const width=Math.max(300,Math.round(host.clientWidth-12)),height=Math.max(240,Math.round(host.clientHeight-8));
    const left=46,right=10,top=16,bottom=Math.min(132,height*.34),plotWidth=width-left-right,plotHeight=height-top-bottom;
    const max=Math.max(1,...entries.map(([,value])=>Number(value)||0));
    const y=(value)=>top+plotHeight-(Math.max(0,Number(value)||0)/max)*plotHeight;
    const axisFormat=/sales value/i.test(label)?(value)=>`₹${compact(value)}`:compact;
    const grid=[0,.5,1].map((fraction)=>{const gy=top+plotHeight*(1-fraction);return `<line x1="${left}" y1="${gy}" x2="${width-right}" y2="${gy}" stroke="#e8eef2" stroke-dasharray="3 6"/><text x="${left-8}" y="${gy+3}" text-anchor="end" fill="#91a0ad" font-size="9">${escapeHtml(axisFormat(max*fraction))}</text>`;}).join('');
    const slot=plotWidth/entries.length,barWidth=Math.min(38,slot*.54),baseline=top+plotHeight;
    const columns=entries.map(([name,value],index)=>{
      const x=left+index*slot+(slot-barWidth)/2,barTop=y(value),barHeight=Math.max(2,baseline-barTop),color=palette[index%palette.length],labelFont=width<360?8:8.5,anchorX=x+barWidth/2,labelY=baseline+8,labelAngle=width<360?-72:-63;
      return `<g tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(name)}" data-tooltip-value="${escapeHtml(formatter(value))}" aria-label="${escapeHtml(name)}: ${escapeHtml(formatter(value))}"><rect class="salesperson-column-track" x="${x}" y="${top}" width="${barWidth}" height="${plotHeight}" rx="${Math.min(10,barWidth/2)}" fill="#f3f6f8"/><rect class="salesperson-column" x="${x}" y="${barTop}" width="${barWidth}" height="${barHeight}" rx="${Math.min(10,barWidth/2)}" fill="url(#salesperson-column-${index})"/><defs><linearGradient id="salesperson-column-${index}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="${color}"/><stop offset="100%" stop-color="${color}" stop-opacity=".48"/></linearGradient></defs><text class="salesperson-name" x="${anchorX}" y="${labelY}" transform="rotate(${labelAngle} ${anchorX} ${labelY})" text-anchor="end" fill="#526a7f" font-size="${labelFont}" font-weight="${index===0?'700':'500'}">${escapeHtml(name)}</text></g>`;
    }).join('');
    host.innerHTML=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}">${grid}${columns}</svg>`;
    bindChartTooltip(host);
  }
  function renderCityTreemap(parent,id,entries,formatter,label,totalValue) {
    const host=graphHost(parent,id,'showgraph-city-treemap'); if(!host)return;
    host.setAttribute('role','img'); host.setAttribute('aria-label',label);
    if(!entries.length){host.innerHTML='<div class="empty-cell">No city data for this selection.</div>';return;}
    const width=Math.max(260,Math.round(host.clientWidth-16)),height=Math.max(240,Math.round(host.clientHeight-8));
    const total=Number(totalValue)||entries.reduce((sum,[,value])=>sum+(Number(value)||0),0);
    const metricLabel=label.toLowerCase().replace(/^cities by /,'');
    const tiles=[];
    const split=(items,box)=>{
      if(items.length===1){tiles.push({entry:items[0],...box});return;}
      const sum=items.reduce((total,[,value])=>total+Math.max(0,Number(value)||0),0);
      let running=0,splitAt=1,best=Infinity;
      for(let index=1;index<items.length;index++){
        running+=Math.max(0,Number(items[index-1][1])||0);
        const distance=Math.abs(running-sum/2);
        if(distance<best){best=distance;splitAt=index;}
      }
      const first=items.slice(0,splitAt),firstSum=first.reduce((value,[,amount])=>value+Math.max(0,Number(amount)||0),0);
      const ratio=sum?firstSum/sum:first.length/items.length;
      if(box.width>=box.height){
        const firstWidth=box.width*ratio;
        split(first,{x:box.x,y:box.y,width:firstWidth,height:box.height});
        split(items.slice(splitAt),{x:box.x+firstWidth,y:box.y,width:box.width-firstWidth,height:box.height});
      }else{
        const firstHeight=box.height*ratio;
        split(first,{x:box.x,y:box.y,width:box.width,height:firstHeight});
        split(items.slice(splitAt),{x:box.x,y:box.y+firstHeight,width:box.width,height:box.height-firstHeight});
      }
    };
    split(entries,{x:0,y:0,width,height});
    const colors=['#128f86','#3978d3','#7461bd','#ce7437','#c8566e','#3488a8','#548347','#a95891','#617b9d','#9c812e'];
    const tilesMarkup=tiles.map((tile,index)=>{
      const gap=5,x=tile.x+gap/2,y=tile.y+gap/2,w=Math.max(1,tile.width-gap),h=Math.max(1,tile.height-gap),[name,value]=tile.entry,color=colors[index%colors.length],share=total?(Number(value)||0)/total*100:0,padding=w<65?8:12;
      const fontSize=Math.max(8,Math.min(13,Math.min(w*.075,h*.2))),lines=wrapSvgLabel(name,w-padding*2,fontSize),maxLines=Math.max(1,Math.floor((h-28)/(fontSize+1))),shownLines=lines.slice(0,maxLines),lineHeight=fontSize+1;
      const nameText=shownLines.map((line,lineIndex)=>`<tspan x="${x+padding}" y="${y+h/2-((shownLines.length-1)*lineHeight)/2+lineIndex*lineHeight+fontSize*.35}">${escapeHtml(line)}</tspan>`).join('');
      const rankLabel=w>=34&&h>=26?`<text class="city-treemap-rank" x="${x+padding}" y="${y+17}" fill="#ffffffb8" font-size="9" font-weight="700">${String(index+1).padStart(2,'0')}</text>`:'';
      const cityLabel=w>=72&&h>=42?`<text class="city-treemap-name" x="${x+padding}" y="${y+h/2}" fill="#fff" font-size="${fontSize}" font-weight="700">${nameText}</text>`:'';
      return `<g tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(name)}" data-tooltip-value="${escapeHtml(formatter(value))} · ${share.toFixed(1)}% of selected ${escapeHtml(metricLabel)}" aria-label="${escapeHtml(name)}: ${escapeHtml(formatter(value))}"><rect class="city-treemap-tile" x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${color}"/>${rankLabel}${cityLabel}</g>`;
    }).join('');
    host.innerHTML=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}; tile area represents ${escapeHtml(metricLabel)}">${tilesMarkup}</svg>`;
    bindChartTooltip(host);
  }
  function renderLineGraph(parent, id, labels, series, formatter, label) {
    const host = graphHost(parent, id, 'showgraph-line-graph');
    if (!host) return;
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', label);
    if (!labels.length || !series.length) { host.innerHTML = '<div class="empty-cell">No trend data for this selection.</div>'; return; }
    const width = 900; const height = 250; const left = 46; const right = 18; const top = 18; const bottom = 44;
    const values = series.flatMap((line) => line.values.map((value) => Number(value) || 0));
    const max = Math.max(1, ...values);
    const x = (index) => left + (labels.length < 2 ? (width - left - right) / 2 : index * (width - left - right) / (labels.length - 1));
    const y = (value) => height - bottom - (Number(value || 0) / max) * (height - top - bottom);
    const grid = [0, .25, .5, .75, 1].map((step) => {
      const gy = height - bottom - step * (height - top - bottom);
      return `<line x1="${left}" y1="${gy}" x2="${width - right}" y2="${gy}" stroke="#e9eff4" stroke-dasharray="3 5"/><text x="${left - 8}" y="${gy + 4}" text-anchor="end" fill="#94a2b2" font-size="12">${formatter(max * step)}</text>`;
    }).join('');
    const paths = series.map((line, index) => {
      const color = palette[index % palette.length];
      const points = line.values.map((value, pointIndex) => `${x(pointIndex)},${y(value)}`).join(' ');
      const dots = line.values.map((value, pointIndex) => `<circle cx="${x(pointIndex)}" cy="${y(value)}" r="4" fill="#fff" stroke="${color}" stroke-width="2"><title>${escapeHtml(line.name)} · ${escapeHtml(labels[pointIndex])}: ${formatter(value)}</title></circle>`).join('');
      return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
    }).join('');
    const xLabels = labels.map((month, index) => `<text x="${x(index)}" y="${height - 12}" text-anchor="middle" fill="#8291a2" font-size="12">${escapeHtml(month)}</text>`).join('');
    const legend = series.map((line, index) => `<span><i style="--legend-color:${palette[index % palette.length]}"></i>${escapeHtml(line.name)}</span>`).join('');
    host.innerHTML = `<div class="showgraph-line-legend">${legend}</div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}">${grid}${paths}${xLabels}</svg>`;
  }
  function renderCustomerTrend(parent, id, labels, series, formatter, axisFormatter, label) {
    const host = graphHost(parent, id, 'showgraph-customer-trend');
    if (!host) return;
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', label);
    if (!labels.length || !series.length) {
      host.innerHTML = '<div class="empty-cell">No customer trend data for this selection.</div>';
      return;
    }
    const width = 900;
    const height = 440;
    const left = 92;
    const right = 28;
    const top = 28;
    const bottom = 62;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const values = series.flatMap((line) => line.values.map((value) => Math.max(0, Number(value) || 0)));
    const max = Math.max(1, ...values);
    const x = (index) => left + (labels.length < 2 ? plotWidth / 2 : index * plotWidth / (labels.length - 1));
    const y = (value) => top + plotHeight - (Math.max(0, Number(value) || 0) / max) * plotHeight;
    const grid = [0, .25, .5, .75, 1].map((step) => {
      const gridY = top + plotHeight * (1 - step);
      return `<line x1="${left}" y1="${gridY}" x2="${width - right}" y2="${gridY}" stroke="#e6edf2" stroke-dasharray="4 6"/><text x="${left - 12}" y="${gridY + 4}" text-anchor="end" fill="#8293a4" font-size="12">${escapeHtml(axisFormatter(max * step))}</text>`;
    }).join('');
    const lines = series.map((line, seriesIndex) => {
      const color = palette[seriesIndex % palette.length];
      const points = line.values.map((value, index) => `${x(index)},${y(value)}`);
      const linePath = points.join(' L ');
      const areaPath = `M ${x(0)} ${top + plotHeight} L ${linePath} L ${x(labels.length - 1)} ${top + plotHeight} Z`;
      const area = `<path d="${areaPath}" fill="${color}" fill-opacity=".055"/>`;
      const path = `<path d="M ${linePath}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      const markers = line.values.map((value, index) => `<g tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(line.name)}" data-tooltip-value="${escapeHtml(labels[index])} · ${escapeHtml(formatter(value))}"><circle cx="${x(index)}" cy="${y(value)}" r="9" fill="${color}" fill-opacity=".13"/><circle cx="${x(index)}" cy="${y(value)}" r="4" fill="#fff" stroke="${color}" stroke-width="2.5"/><title>${escapeHtml(line.name)} · ${escapeHtml(labels[index])}: ${escapeHtml(formatter(value))}</title></g>`).join('');
      return `${area}${path}${markers}`;
    }).join('');
    const labelStep = Math.max(1, Math.ceil(labels.length / 8));
    const monthLabels = labels.map((month, index) => {
      if (index % labelStep !== 0 && index !== labels.length - 1) return '';
      return `<text x="${x(index)}" y="${height - 24}" text-anchor="middle" fill="#8291a2" font-size="11">${escapeHtml(month)}</text>`;
    }).join('');
    const legend = series.map((line, index) => `<span><i style="--series-color:${palette[index % palette.length]}"></i><span>${escapeHtml(line.name)}</span></span>`).join('');
    host.innerHTML = `<div class="customer-trend-legend">${legend}</div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}">${grid}${lines}${monthLabels}</svg>`;
    bindChartTooltip(host);
  }
  function update(records) {
    currentRecords = records;
    const metricFor = (section, fallback) => document.querySelector(`[data-show-by="${section}"]`)?.value || fallback;
    const metricLabelFor = (metric) => metric === 'quantity' ? 'Quantity' : 'Sales value';
    const metricHeadingLabelFor = (metric) => metric === 'quantity' ? 'Quantity' : 'Sales Value';
    const formatFor = (metric) => (value) => metric === 'quantity'
      ? Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
      : inr(value);
    const formatHomepageTableMetric = (value, tableMetric) => tableMetric === 'quantity'
      ? Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
      : inr(value);
    const monthData = monthlySales(records);
    const performanceMetric = metricFor('performance', 'revenue');
    const performanceLabel = metricLabelFor(performanceMetric);
    const formatPerformanceMetric = formatFor(performanceMetric);
    document.querySelector('#performance h2').textContent = `Month-wise ${metricHeadingLabelFor(performanceMetric)}`;
    document.getElementById('trend-chart').setAttribute('aria-label', `Monthly ${performanceLabel.toLowerCase()} chart`);
    document.querySelector('#performance .chart-legend span:first-child').innerHTML = `<i class="legend-dot"></i>${performanceLabel}`;
    document.querySelector('#performance .chart-legend span:nth-child(2)').style.display = 'none';
    render('trend-chart', { type: 'line', data: { labels: monthData.map(([name]) => name), datasets: [{ label: performanceLabel, data: monthData.map(([, value]) => value[performanceMetric]), borderColor: '#138f84', backgroundColor: '#16a39433', pointRadius: 2, tension: .32 }] }, options: { ...baseOptions(), plugins: { ...baseOptions().plugins, legend: { display: false } } } });
    renderMonthlyGraph('.trend-wrap', 'showgraph-performance-bars', monthData.map(([month, values]) => [month, values[performanceMetric]]), formatPerformanceMetric, performanceLabel);
    const monthlyRevenue = monthData.reduce((sum, [, month]) => sum + month.revenue, 0);
    const monthlyQuantity = monthData.reduce((sum, [, month]) => sum + month.quantity, 0);
    const monthlyTransactions = monthData.reduce((sum, [, month]) => sum + month.transactions, 0);
    document.getElementById('monthly-sales-rows').innerHTML = monthData.map(([name, month]) => `<tr><td>${escapeHtml(name)}</td><td class="numeric amount-cell">${inr(month.revenue)}</td><td class="numeric">${Number(month.quantity).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td><td class="numeric">${month.transactions.toLocaleString('en-IN')}</td></tr>`).join('') || '<tr><td colspan="4" class="empty-cell">No monthly sales data for this selection.</td></tr>';
    document.getElementById('monthly-sales-total').innerHTML = monthData.length ? `<tr><th>Total</th><th class="numeric">${inr(monthlyRevenue)}</th><th class="numeric">${monthlyQuantity.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</th><th class="numeric">${monthlyTransactions.toLocaleString('en-IN')}</th></tr>` : '';

    const productRecords = records.filter((record) => record.product);
    const productMetric = metricFor('products', 'quantity');
    const productLabel = metricLabelFor(productMetric);
    const formatProductMetric = formatFor(productMetric);
    const productTotals = aggregate(productRecords, 'product', productMetric);
    const productRevenueTotals = aggregate(productRecords, 'product', 'revenue');
    const productRevenue = productRevenueTotals.reduce((sum, [, value]) => sum + value, 0);
    const productQuantity = Object.fromEntries(aggregate(productRecords, 'product', 'quantity'));
    const productPage = pageEntries(productTotals, 'products');
    const topProducts = productPage.items;
    document.querySelector('#products .product-analytics-panel h2').textContent = `Products by ${metricHeadingLabelFor(productMetric)}`;
    document.getElementById('product-chart').setAttribute('aria-label', `Products by ${productLabel.toLowerCase()} chart`);
    document.querySelector('#products .product-analytics-panel .chart-legend').style.display = 'none';
    render('product-chart', { type: 'bar', data: { labels: topProducts.map(([name]) => name), datasets: [{ label: productLabel, data: topProducts.map(([, value]) => value), backgroundColor: productMetric === 'quantity' ? '#477cf0' : '#ccebe6', borderRadius: 4, maxBarThickness: 15, xAxisID: 'x' }] }, options: { ...baseOptions('y'), plugins: { ...baseOptions('y').plugins, tooltip: { ...baseOptions('y').plugins.tooltip, callbacks: { label: (c) => ` ${productLabel} ${formatProductMetric(c.parsed.x)}` } } }, scales: horizontalAxes() } });
    const productAxisFormat = productMetric === 'quantity' ? (value)=>compact(value) : (value)=>`₹${compact(value)}`;
    renderProductColumns('product-chart', 'showgraph-product-bars', topProducts, formatProductMetric, productLabel, productAxisFormat);
    const productQuantityTotal = Object.values(productQuantity).reduce((sum, value) => sum + value, 0);
    const monthlyProductHead = document.getElementById('product-revenue-head');
    if (monthlyProductHead) {
      const productTableMetric = productMetric;
      const productTableLabel = productLabel;
      const productTableRows = aggregate(productRecords, 'product', productTableMetric);
      const productTableTotal = productTableRows.reduce((sum, [, value]) => sum + value, 0);
      const productMonths = monthlySales(records).map(([month]) => month);
      const productMonthValues = new Map();
      const productMonthTotals = new Map(productMonths.map((month) => [month, 0]));
      for (const record of productRecords) {
        if (!record.month) continue;
        const productKey = nameKey(record.product);
        if (!productMonthValues.has(productKey)) productMonthValues.set(productKey, new Map());
        const value = Number(record[productTableMetric]) || 0;
        const monthValues = productMonthValues.get(productKey);
        monthValues.set(record.month, (monthValues.get(record.month) || 0) + value);
        productMonthTotals.set(record.month, (productMonthTotals.get(record.month) || 0) + value);
      }
      document.querySelector('#products .product-table-heading h3').textContent = `Product ${metricHeadingLabelFor(productMetric)} details`;
      document.querySelector('#products .product-table-heading span').textContent = `All products · highest ${productLabel.toLowerCase()} first`;
      document.querySelector('#products .product-revenue-table').setAttribute('aria-label', `Monthly product ${productLabel.toLowerCase()}`);
      monthlyProductHead.innerHTML = `<tr><th>Product</th><th class="numeric">Total ${productTableLabel.toLowerCase()}</th>${productMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
      document.getElementById('product-revenue-rows').innerHTML = productTableRows.map(([name, total]) => {
        const monthValues = productMonthValues.get(nameKey(name)) || new Map();
        return `<tr><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${formatHomepageTableMetric(total, productTableMetric)}</td>${productMonths.map((month) => `<td class="numeric amount-cell">${formatHomepageTableMetric(monthValues.get(month) || 0, productTableMetric)}</td>`).join('')}</tr>`;
      }).join('') || `<tr><td colspan="${productMonths.length + 2}" class="empty-cell">No product sales match this selection.</td></tr>`;
      document.getElementById('product-revenue-total').innerHTML = productTableRows.length ? `<tr><th>Total</th><th class="numeric">${formatHomepageTableMetric(productTableTotal, productTableMetric)}</th>${productMonths.map((month) => `<th class="numeric">${formatHomepageTableMetric(productMonthTotals.get(month) || 0, productTableMetric)}</th>`).join('')}</tr>` : '';
    } else {
      document.getElementById('product-revenue-rows').innerHTML = productTotals.map(([name], index) => { const revenue = productRevenueTotals.find(([product]) => product === name)?.[1] || 0; return `<tr><td class="numeric rank-cell">${(index + 1).toLocaleString('en-IN')}</td><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${inr(revenue)}</td><td class="numeric">${Number(productQuantity[name] || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td><td class="numeric"><span class="share-pill">${productRevenue ? (revenue / productRevenue * 100).toFixed(1) : '0.0'}%</span></td></tr>`; }).join('') || '<tr><td colspan="5" class="empty-cell">No product sales match this selection.</td></tr>';
      document.getElementById('product-revenue-total').innerHTML = productTotals.length ? `<tr><th></th><th>Total</th><th class="numeric">${inr(productRevenue)}</th><th class="numeric">${productQuantityTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</th><th class="numeric">${productRevenue ? '100.0%' : '0.0%'}</th></tr>` : '';
    }

    const categoryMetric = metricFor('category', 'quantity');
    const categoryLabel = metricLabelFor(categoryMetric);
    const formatCategoryMetric = formatFor(categoryMetric);
    document.querySelector('#products .category-mix-panel h2').textContent = `Category ${metricHeadingLabelFor(categoryMetric)}`;
    document.querySelector('#products .category-mix-panel .panel-note').textContent = `MONTHLY ${categoryLabel.toUpperCase()} BY CATEGORY`;
    const categories = aggregate(records.filter((record) => record.category), 'category', categoryMetric);
    const totalCategoryMetric = records.reduce((sum, record) => sum + (Number(record[categoryMetric]) || 0), 0);
    const allMonthMetricTotals = new Map(monthData.map(([month, totals]) => [month, Number(totals[categoryMetric]) || 0]));
    const mixLabel = categoryMetric === 'quantity' ? 'quantity' : 'sales';
    const categoryMonths = monthlySales(records).map(([month]) => month);
    const categoryMonthRevenue = new Map();
    const categoryMonthTotals = new Map(categoryMonths.map((month) => [month, 0]));
    for (const record of records) {
      if (!record.category || !record.month) continue;
      const categoryKey = nameKey(record.category);
      if (!categoryMonthRevenue.has(categoryKey)) categoryMonthRevenue.set(categoryKey, new Map());
      const revenue = Number(record[categoryMetric]) || 0;
      const monthRevenue = categoryMonthRevenue.get(categoryKey);
      monthRevenue.set(record.month, (monthRevenue.get(record.month) || 0) + revenue);
      categoryMonthTotals.set(record.month, (categoryMonthTotals.get(record.month) || 0) + revenue);
    }
    if (categoryRankMonth && !categoryMonths.includes(categoryRankMonth)) categoryRankMonth = '';
    if (categoryRankBy === 'month' && !categoryRankMonth) categoryRankMonth = categoryMonths.at(-1) || '';
    renderRevenueSortControls('category', categoryRankBy, categoryRankMonth, categoryMonths);
    const categoryTableRows = [...categories].sort((a, b) => {
      const aValue = categoryRankBy === 'month' ? categoryMonthRevenue.get(nameKey(a[0]))?.get(categoryRankMonth) || 0 : a[1];
      const bValue = categoryRankBy === 'month' ? categoryMonthRevenue.get(nameKey(b[0]))?.get(categoryRankMonth) || 0 : b[1];
      return bValue - aValue;
    });
    document.getElementById('category-month-head').innerHTML = `<tr><th>Category</th><th class="numeric">Total ${categoryLabel.toLowerCase()}</th>${categoryMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
    document.querySelector('#products .category-contribution-table').setAttribute('aria-label', `Category ${categoryLabel.toLowerCase()} by month`);
    document.getElementById('category-contribution-rows').innerHTML = categoryTableRows.map(([name, total], index) => {
      const monthValues = categoryMonthRevenue.get(nameKey(name)) || new Map();
      return `<tr><td><span class="category-name"><i style="--category-color:${palette[index % palette.length]}"></i>${escapeHtml(name)}</span></td><td class="numeric amount-cell">${formatCategoryMetric(total)}</td>${categoryMonths.map((month) => `<td class="numeric amount-cell">${formatCategoryMetric(monthValues.get(month) || 0)}</td>`).join('')}</tr>`;
    }).join('') || `<tr><td colspan="${categoryMonths.length + 2}" class="empty-cell">No category sales match this selection.</td></tr>`;
    document.getElementById('category-contribution-total').innerHTML = categories.length ? `<tr><th>Total</th><th class="numeric">${formatCategoryMetric(categories.reduce((sum, [, value]) => sum + value, 0))}</th>${categoryMonths.map((month) => `<th class="numeric">${formatCategoryMetric(categoryMonthTotals.get(month) || 0)}</th>`).join('')}</tr>` : '';
    const categoryTrendGrid = document.getElementById('category-chart');
    if (categoryTrendGrid) {
      categoryTrendGrid.setAttribute('aria-label', `Monthly ${categoryLabel.toLowerCase()} trends by category`);
      document.querySelector('.category-mix-panel .panel-note').textContent = `MONTHLY ${categoryLabel.toUpperCase()} BY CATEGORY`;
      const trendPage = pageEntries(categoryTableRows, 'category-trends', 10);
      categoryTrendGrid.innerHTML = trendPage.items.map(([name, total], index) => {
        const values = categoryMonths.map((month) => categoryMonthRevenue.get(nameKey(name))?.get(month) || 0);
        const width = 240; const height = 78; const pad = 10;
        const minValue = Math.min(...values); const maxValue = Math.max(...values);
        const range = maxValue - minValue || Math.max(maxValue * .1, 1);
        const low = minValue === maxValue ? minValue - range / 2 : minValue;
        const high = minValue === maxValue ? maxValue + range / 2 : maxValue;
        const points = values.map((value, pointIndex) => `${pad + pointIndex * (width - pad * 2) / Math.max(1, values.length - 1)},${height - pad - ((value - low) / (high - low)) * (height - pad * 2)}`);
        const areaPoints = [`${pad},${height - pad}`, ...points, `${width - pad},${height - pad}`].join(' ');
        const color = palette[index % palette.length];
        const guides = [0.25, 0.5, 0.75].map((fraction) => {
          const y = pad + fraction * (height - pad * 2);
          return `<line x1="${pad}" y1="${y}" x2="${width - pad}" y2="${y}" stroke="#e9eef2" stroke-width="1" stroke-dasharray="3 5"></line>`;
        }).join('');
        const pointMarks = values.map((value, pointIndex) => {
          const x = pad + pointIndex * (width - pad * 2) / Math.max(1, values.length - 1);
          const y = height - pad - ((value - low) / (high - low)) * (height - pad * 2);
          const isLatest = pointIndex === values.length - 1;
          return `${isLatest ? `<circle cx="${x}" cy="${y}" r="7" fill="${color}" fill-opacity=".16"></circle>` : ''}<circle tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(name)} · ${escapeHtml(categoryMonths[pointIndex] || '')}" data-tooltip-value="${escapeHtml(formatCategoryMetric(value))}" cx="${x}" cy="${y}" r="${isLatest ? 5 : 3.5}" fill="#fff" stroke="${color}" stroke-width="${isLatest ? 2.5 : 1.8}"><title>${escapeHtml(categoryMonths[pointIndex] || '')}: ${formatCategoryMetric(value)}</title></circle>`;
        }).join('');
        const rankedValue = categoryRankBy === 'month' ? categoryMonthRevenue.get(nameKey(name))?.get(categoryRankMonth) || 0 : total;
        const shareTotal = categoryRankBy === 'month' ? allMonthMetricTotals.get(categoryRankMonth) || 0 : totalCategoryMetric;
        const share = shareTotal > 0 ? (rankedValue / shareTotal) * 100 : 0;
        const gradientId = `category-area-${index}`;
        return `<article class="category-trend-card" role="listitem" style="--category-color:${color}" tabindex="0" data-chart-tooltip="true" data-tooltip-title="${escapeHtml(name)}" data-tooltip-value="${escapeHtml(categoryLabel)} ${escapeHtml(formatCategoryMetric(rankedValue))} · ${share.toFixed(1)}% of total ${mixLabel}"><div class="category-trend-card-heading"><strong title="${escapeHtml(name)}">${escapeHtml(name)}</strong><span>${share.toFixed(1)}% of ${mixLabel}</span></div><div class="category-trend-card-value"><span>${escapeHtml(categoryLabel)}</span><strong>${formatCategoryMetric(rankedValue)}</strong></div><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(name)} monthly ${categoryLabel.toLowerCase()} trend"><defs><linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity=".24"></stop><stop offset="100%" stop-color="${color}" stop-opacity=".015"></stop></linearGradient></defs>${guides}<polygon points="${areaPoints}" fill="url(#${gradientId})"></polygon><polyline points="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"></polyline>${pointMarks}</svg><div class="category-trend-card-axis"><span>${escapeHtml(categoryMonths[0] || 'No month data')}</span><span>${escapeHtml(categoryMonths.at(-1) || '')}</span></div></article>`;
      }).join('') || '<div class="empty-cell">No category trend data for this selection.</div>';
      bindChartTooltip(categoryTrendGrid);
    }

    const customerMetric = metricFor('customers', 'revenue');
    const customerLabel = metricLabelFor(customerMetric);
    const formatCustomerMetric = formatFor(customerMetric);
    const customerMonthsAll = monthlySales(records).map(([month]) => month);
    const allCustomerMonthRevenue = new Map();
    for (const record of records) {
      if (!record.customer || !record.month) continue;
      const customerKey = nameKey(record.customer);
      if (!allCustomerMonthRevenue.has(customerKey)) allCustomerMonthRevenue.set(customerKey, new Map());
      const revenue = Number(record[customerMetric]) || 0;
      const monthValues = allCustomerMonthRevenue.get(customerKey);
      monthValues.set(record.month, (monthValues.get(record.month) || 0) + revenue);
    }
    if (customerRankMonth && !customerMonthsAll.includes(customerRankMonth)) customerRankMonth = '';
    if (customerRankBy === 'month' && !customerRankMonth) customerRankMonth = customerMonthsAll.at(-1) || '';
    renderRevenueSortControls('customer', customerRankBy, customerRankMonth, customerMonthsAll);
    const customerTableRows = aggregate(records.filter((record) => record.customer), 'customer', customerMetric).sort((a, b) => {
      const aValue = customerRankBy === 'month' ? allCustomerMonthRevenue.get(nameKey(a[0]))?.get(customerRankMonth) || 0 : a[1];
      const bValue = customerRankBy === 'month' ? allCustomerMonthRevenue.get(nameKey(b[0]))?.get(customerRankMonth) || 0 : b[1];
      return bValue - aValue;
    });
    const topCustomerPage = pageEntries(customerTableRows, 'top-customers');
    const topCustomers = topCustomerPage.items;
    document.querySelector('#customers h2').textContent = `Customers by ${metricHeadingLabelFor(customerMetric)}`;
    document.querySelector('#customers .panel-note').textContent = `${customerLabel.toUpperCase()} BY CUSTOMER AND MONTH`;
    document.querySelector('#customers .customer-table-heading h3').textContent = `Customer ${metricHeadingLabelFor(customerMetric)} by month`;
    document.querySelector('#customers .customer-chart-card:first-child h3').textContent = `Top customers by ${metricHeadingLabelFor(customerMetric)}`;
    document.querySelector('#customers .customer-chart-card:nth-child(2) h3').textContent = `Monthly ${metricHeadingLabelFor(customerMetric)} trends`;
    document.getElementById('customer-revenue-chart').setAttribute('aria-label', `Top customers by ${customerLabel.toLowerCase()}`);
    document.getElementById('customer-monthly-chart').setAttribute('aria-label', `Monthly ${customerLabel.toLowerCase()} trends for customers`);
    const topCustomerValues = topCustomers.map(([name, total]) => customerRankBy === 'month' ? allCustomerMonthRevenue.get(nameKey(name))?.get(customerRankMonth) || 0 : total);
    document.querySelector('#customers .customer-chart-card:first-child .customer-chart-heading .chart-pager').setAttribute('aria-label', `Customer ranking pages, ${customerLabel.toLowerCase()}`);
    const customerRevenueOptions = baseOptions('y');
    render('customer-revenue-chart', { type: 'bar', data: { labels: topCustomers.map(([name]) => name), datasets: [{ label: customerRankBy === 'month' ? `${customerRankMonth} ${customerLabel.toLowerCase()}` : `Total ${customerLabel.toLowerCase()}`, data: topCustomerValues, backgroundColor: '#477cf0', borderRadius: 5, maxBarThickness: 22 }] }, options: { ...customerRevenueOptions, scales: horizontalAxes(), plugins: { ...customerRevenueOptions.plugins, tooltip: { ...customerRevenueOptions.plugins.tooltip, callbacks: { label: (context) => ` ${customerLabel} ${formatCustomerMetric(context.parsed.x)}` } } } } });
    const customerTotal = records.reduce((sum, record) => sum + (Number(record[customerMetric]) || 0), 0);
    renderCustomerBars('customer-revenue-chart', 'showgraph-customer-bars', topCustomers.map(([name], index) => [name, topCustomerValues[index]]), formatCustomerMetric, `Top customers by ${customerLabel.toLowerCase()}`, customerTotal);

    const customerTrendPage = pageEntries(customerTableRows, 'customer-trends', 5);
    const topCustomerNames = customerTrendPage.items.map(([name]) => name);
    const topCustomerSet = new Set(topCustomerNames.map(nameKey));
    const customerMonths = monthlySales(records.filter((record) => topCustomerSet.has(nameKey(record.customer))));
    const customerSeries = topCustomerNames.map((name) => ({ name, values: customerMonths.map(([month]) => allCustomerMonthRevenue.get(nameKey(name))?.get(month) || 0) }));
    const customerAxisFormat = (value) => customerMetric === 'quantity' ? compact(value) : `₹${compact(value)}`;
    renderCustomerTrend('customer-monthly-chart', 'showgraph-customer-lines', customerMonths.map(([month]) => month), customerSeries, formatCustomerMetric, customerAxisFormat, `Monthly ${customerLabel.toLowerCase()} trends for top customers`);
    const customerTrendOptions = baseOptions();
    render('customer-monthly-chart', { type: 'line', data: { labels: customerMonths.map(([name]) => name), datasets: topCustomerNames.map((name, index) => ({ label: name, data: customerMonths.map(([month]) => allCustomerMonthRevenue.get(nameKey(name))?.get(month) || 0), borderColor: palette[index], backgroundColor: palette[index], pointBackgroundColor: '#fff', pointBorderColor: palette[index], pointBorderWidth: 2, pointRadius: 3, borderWidth: 2, tension: .3 })) }, options: { ...customerTrendOptions, interaction: { mode: 'index', intersect: false }, plugins: { ...customerTrendOptions.plugins, legend: { display: true, position: 'bottom', labels: { boxWidth: 8, boxHeight: 8, color: '#718198', font: { family: 'DM Sans', size: 10 }, usePointStyle: true, pointStyle: 'circle' } } } } });

    const customerPage = pageEntries(customerTableRows, 'customers');
    document.querySelector('#customers .customer-revenue-table').setAttribute('aria-label', `Customer ${customerLabel.toLowerCase()} by month`);
    document.getElementById('customer-month-head').innerHTML = `<tr><th>Customer name</th><th class="numeric">Total ${customerLabel.toLowerCase()}</th>${customerMonthsAll.map((month) => `<th class="numeric">${escapeHtml(month)}</th>`).join('')}</tr>`;
    document.getElementById('customer-revenue-rows').innerHTML = customerPage.items.map(([name, total]) => {
      const monthValues = allCustomerMonthRevenue.get(nameKey(name)) || new Map();
      return `<tr><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${formatCustomerMetric(total)}</td>${customerMonthsAll.map((month) => `<td class="numeric">${formatCustomerMetric(monthValues.get(month) || 0)}</td>`).join('')}</tr>`;
    }).join('') || `<tr><td colspan="${customerMonthsAll.length + 2}" class="empty-cell">No customer sales match this selection.</td></tr>`;
    document.getElementById('customer-revenue-total').innerHTML = customerPage.items.length ? `<tr><th>Page total</th><th class="numeric">${formatCustomerMetric(customerPage.items.reduce((sum, [, value]) => sum + value, 0))}</th>${customerMonthsAll.map((month) => `<th class="numeric">${formatCustomerMetric(customerPage.items.reduce((sum, [name]) => sum + (allCustomerMonthRevenue.get(nameKey(name))?.get(month) || 0), 0))}</th>`).join('')}</tr>` : '';
    const geographyMetric = metricFor('geography', 'quantity');
    const geographyLabel = metricLabelFor(geographyMetric);
    const formatGeographyMetric = formatFor(geographyMetric);
    const states = stateSales(records);
    const stateRevenue = states.reduce((sum, state) => sum + state.revenue, 0);
    const stateQuantity = states.reduce((sum, state) => sum + state.quantity, 0);
    const monthlyStateHead = document.getElementById('state-sales-head');
    document.querySelector('#geography h2').textContent = `Statewise ${metricHeadingLabelFor(geographyMetric)}`;
    document.querySelector('#geography .state-chart-card h3').textContent = `${metricHeadingLabelFor(geographyMetric)} contribution`;
    document.getElementById('state-chart').setAttribute('aria-label', `Statewise ${geographyLabel.toLowerCase()} contribution chart`);
    document.querySelector('#geography .state-chart-card .customer-chart-heading span').textContent = 'Known states/UTs only';
    if (monthlyStateHead) document.querySelector('#geography .panel-note').textContent = `MONTHLY ${geographyLabel.toUpperCase()} BY STATE`;
    const stateMetricTotal = states.reduce((sum, state) => sum + state[geographyMetric], 0);
    const stateEntries = [...states].sort((a,b)=>b[geographyMetric]-a[geographyMetric]).map((state)=>[state.name,state[geographyMetric]]);
    const statePage = pageEntries(stateEntries, 'states');
    const visibleStateNames = new Set(statePage.items.map(([name]) => nameKey(name)));
    const otherStatesTotal = stateEntries.filter(([name]) => !visibleStateNames.has(nameKey(name))).reduce((sum, [, value]) => sum + value, 0);
    const stateChartEntries = otherStatesTotal > 0 ? [...statePage.items, ['Other states', otherStatesTotal]] : statePage.items;
    render('state-chart', { type: 'pie', data: { labels: states.map((state) => state.name), datasets: [{ data: states.map((state) => state[geographyMetric]), backgroundColor: states.map((state, index) => palette[index % palette.length]), borderColor: '#fff', borderWidth: 3, hoverOffset: 5 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => ` ${context.label}: ${formatGeographyMetric(context.parsed)} (${stateMetricTotal ? (context.parsed / stateMetricTotal * 100).toFixed(1) : '0.0'}%)` } } } } });
    renderDonutGraph('state-chart', 'showgraph-state-bars', stateChartEntries, formatGeographyMetric, `Statewise ${geographyLabel.toLowerCase()} contribution`, stateMetricTotal, geographyMetric === 'quantity' ? 'QUANTITY TOTAL' : 'SALES VALUE TOTAL');
    if (monthlyStateHead) {
      const homepageStates = stateSales(records)
        .sort((a, b) => b[geographyMetric] - a[geographyMetric]);
      const stateMonths = monthData.map(([month]) => month);
      const stateMonthValues = new Map();
      const stateMonthTotals = new Map(stateMonths.map((month) => [month, 0]));
      for (const record of records) {
        const stateName = canonicalState(record.state);
        if (!stateName || !record.month) continue;
        const stateKey = nameKey(stateName);
        if (!stateMonthValues.has(stateKey)) stateMonthValues.set(stateKey, new Map());
        const value = Number(record[geographyMetric]) || 0;
        const monthValues = stateMonthValues.get(stateKey);
        monthValues.set(record.month, (monthValues.get(record.month) || 0) + value);
        stateMonthTotals.set(record.month, (stateMonthTotals.get(record.month) || 0) + value);
      }
      monthlyStateHead.innerHTML = `<tr><th>State</th><th class="numeric">Total ${geographyLabel.toLowerCase()}</th>${stateMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
      document.querySelector('#geography .state-sales-table').setAttribute('aria-label', `Monthly state ${geographyLabel.toLowerCase()}`);
      document.getElementById('state-sales-rows').innerHTML = homepageStates.map((state, index) => {
        const monthValues = stateMonthValues.get(nameKey(state.name)) || new Map();
        return `<tr><td><span class="state-name"><i style="--state-color:${palette[index % palette.length]}"></i>${escapeHtml(state.name)}</span></td><td class="numeric amount-cell">${formatGeographyMetric(state[geographyMetric])}</td>${stateMonths.map((month) => `<td class="numeric amount-cell">${formatGeographyMetric(monthValues.get(month) || 0)}</td>`).join('')}</tr>`;
      }).join('') || `<tr><td colspan="${stateMonths.length + 2}" class="empty-cell">No state sales match this selection.</td></tr>`;
      document.getElementById('state-sales-total').innerHTML = homepageStates.length ? `<tr><th>Total</th><th class="numeric">${formatGeographyMetric(homepageStates.reduce((sum, state) => sum + state[geographyMetric], 0))}</th>${stateMonths.map((month) => `<th class="numeric">${formatGeographyMetric(stateMonthTotals.get(month) || 0)}</th>`).join('')}</tr>` : '';
    } else {
      document.getElementById('state-sales-rows').innerHTML = states.map((state, index) => `<tr><td><span class="state-name"><i style="--state-color:${palette[index % palette.length]}"></i>${escapeHtml(state.name)}</span></td><td class="numeric amount-cell">${inr(state.revenue)}</td><td class="numeric">${state.quantity.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td><td class="numeric"><span class="share-pill">${stateRevenue ? (state.revenue / stateRevenue * 100).toFixed(1) : '0.0'}%</span></td></tr>`).join('') || '<tr><td colspan="4" class="empty-cell">No state sales match this selection.</td></tr>';
      document.getElementById('state-sales-total').innerHTML = states.length ? `<tr><th>Total</th><th class="numeric">${inr(stateRevenue)}</th><th class="numeric">${stateQuantity.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</th><th class="numeric">${stateRevenue ? '100.0%' : '0.0%'}</th></tr>` : '';
    }
    const monthlyTeamHead = document.getElementById('team-sales-head');
    const teamMetric = metricFor('salespeople', 'quantity');
    const teamLabel = metricLabelFor(teamMetric);
    const formatTeamMetric = formatFor(teamMetric);
    document.querySelector('#team h2').textContent = `Salesperson ${metricHeadingLabelFor(teamMetric)}`;
    document.getElementById('salesperson-chart').setAttribute('aria-label', `Salesperson ${teamLabel.toLowerCase()} chart`);
    const people = pageEntries(aggregate(records.filter((record) => record.salesperson), 'salesperson', teamMetric), 'salespeople', 6).items;
    renderSalespersonColumns('salesperson-chart', 'showgraph-salesperson-bars', people, formatTeamMetric, `${teamLabel} by salesperson`);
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
      document.querySelector('#team .panel-note').textContent = `HOVER A BAR FOR ${teamLabel.toUpperCase()}`;
      monthlyTeamHead.innerHTML = `<tr><th>Salesperson</th><th class="numeric">Total ${teamLabel.toLowerCase()}</th>${teamMonths.map((month) => `<th class="numeric month-group">${escapeHtml(month)}</th>`).join('')}</tr>`;
      document.querySelector('#team .team-sales-table').setAttribute('aria-label', `Monthly salesperson ${teamLabel.toLowerCase()}`);
      document.getElementById('team-sales-rows').innerHTML = teamRows.map(([name, total]) => {
        const monthValues = teamMonthValues.get(nameKey(name)) || new Map();
        return `<tr><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${formatTeamMetric(total)}</td>${teamMonths.map((month) => `<td class="numeric amount-cell">${formatTeamMetric(monthValues.get(month) || 0)}</td>`).join('')}</tr>`;
      }).join('') || `<tr><td colspan="${teamMonths.length + 2}" class="empty-cell">No salesperson sales match this selection.</td></tr>`;
      document.getElementById('team-sales-total').innerHTML = teamRows.length ? `<tr><th>Total</th><th class="numeric">${formatTeamMetric(teamRows.reduce((sum, [, value]) => sum + value, 0))}</th>${teamMonths.map((month) => `<th class="numeric">${formatTeamMetric(teamMonthTotals.get(month) || 0)}</th>`).join('')}</tr>` : '';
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
    const cityMetric = metricFor('cities', 'quantity');
    const cityLabel = metricLabelFor(cityMetric);
    const formatCityMetric = formatFor(cityMetric);
    const cityPage = pageEntries(aggregate(cityRecords, 'city', cityMetric), 'cities');
    const cityTotal = records.filter((record) => !selectedCityMonth || record.month === selectedCityMonth).reduce((sum, row) => sum + (Number(row[cityMetric]) || 0), 0);
    const monthlyCityHead = document.getElementById('city-sales-head');
    document.querySelector('#team .city-panel h2').textContent = `Cities by ${metricHeadingLabelFor(cityMetric)}`;
    document.getElementById('city-chart').setAttribute('aria-label', `Cities by ${cityLabel.toLowerCase()} chart`);
    renderCityTreemap('city-chart', 'showgraph-city-bars', cityPage.items, formatCityMetric, `Cities by ${cityLabel.toLowerCase()}`, cityTotal);
    document.getElementById('city-list').innerHTML = cityPage.items.map(([name, value], i) => `<div class="rank-row"><span class="rank-index">${cityPage.offset + i + 1}</span><span class="rank-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span><span class="rank-value">${formatCityMetric(value)}<small class="rank-share">${cityTotal ? (value / cityTotal * 100).toFixed(1) : '0.0'}% of selected ${cityLabel.toLowerCase()}</small></span></div>`).join('') || '<div class="empty-cell">No city data</div>';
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
      document.querySelector('#team .city-sales-table').setAttribute('aria-label', `Monthly city ${cityLabel.toLowerCase()}`);
      document.getElementById('city-sales-rows').innerHTML = cityRows.map(([name, total]) => {
        const monthValues = cityMonthValues.get(nameKey(name)) || new Map();
        return `<tr><td title="${escapeHtml(name)}">${escapeHtml(name)}</td><td class="numeric amount-cell">${formatCityMetric(total)}</td>${cityMonths.map((month) => `<td class="numeric amount-cell">${formatCityMetric(monthValues.get(month) || 0)}</td>`).join('')}</tr>`;
      }).join('') || `<tr><td colspan="${cityMonths.length + 2}" class="empty-cell">No city sales match this selection.</td></tr>`;
      document.getElementById('city-sales-total').innerHTML = cityRows.length ? `<tr><th>Total</th><th class="numeric">${formatCityMetric(cityRows.reduce((sum, [, value]) => sum + value, 0))}</th>${cityMonths.map((month) => `<th class="numeric">${formatCityMetric(cityMonthTotals.get(month) || 0)}</th>`).join('')}</tr>` : '';
    }
  }
  function renderRevenueSortControls(key, rankBy, month, months) {
    const container = document.querySelector(`[data-revenue-controls="${key}"]`);
    if (!container) return;
    const metricKey = key === 'customer' ? 'customers' : key;
    const fallbackMetric = key === 'customer' ? 'revenue' : 'quantity';
    const metricLabel = (document.querySelector(`[data-show-by="${metricKey}"]`)?.value || fallbackMetric) === 'quantity' ? 'quantity' : 'sales value';
    container.innerHTML = `<label>Rank by<select data-revenue-rank-by="${key}"><option value="overall"${rankBy === 'overall' ? ' selected' : ''}>Total ${metricLabel} (all months)</option><option value="month"${rankBy === 'month' ? ' selected' : ''}>Monthly ${metricLabel}</option></select></label><label>Month<select data-revenue-rank-month="${key}"${rankBy === 'overall' ? ' disabled' : ''}>${months.map((name) => `<option value="${escapeHtml(name)}"${month === name ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select></label><button type="button" class="revenue-sort-apply" data-revenue-sort-apply="${key}">${rankBy === 'overall' ? `Sort by total ${metricLabel}` : `Sort by selected month ${metricLabel}`}</button>`;
  }
  function escapeHtml(text) { return String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
  window.DashboardCharts = { update, aggregate, monthlySales, customerMonthSales, stateSales, sortMonths: (entries) => [...entries].sort(monthSort), changePage };
})();
