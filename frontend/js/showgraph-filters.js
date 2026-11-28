(() => {
  const fields = ['year', 'month', 'state', 'salesperson', 'customer', 'product'];
  const labels = { year: 'Year', month: 'Month', state: 'State', salesperson: 'Salesperson', customer: 'Customer', product: 'Product' };
  const categoryAliases = {
    '13gaugelpolyestergloves': '13gaugepolyestergloves',
    '10gaugepolyesterglvoes': '10gaugepolyestergloves',
    'nitrilegreenfolklined': 'nitrilegreenflocklined',
    'nitrilegreenflocklined': 'nitrilegreenflocklined'
  };
  function categoryKey(value) {
    const key = String(value ?? '').toLocaleLowerCase('en-IN').replace(/[^a-z0-9]/g, '');
    return categoryAliases[key] || key;
  }
  function valueKey(value) { return String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN'); }
  function preferredName(current, candidate) { return /^[A-Z]/.test(current) || !/^[A-Z]/.test(candidate) ? current : candidate; }
  function categoryInputs() { return [...document.querySelectorAll('[data-category-filter]')]; }
  function valueFor(row, field) {
    if (field !== 'year') return row[field];
    const explicitYear = String(row.year || '').trim();
    if (explicitYear) return explicitYear;
    const dateYear = String(row.date || '').match(/^(\d{4})-/);
    const monthYear = String(row.month || '').match(/\b(\d{4})\b/);
    return dateYear?.[1] || monthYear?.[1] || '';
  }
  function valuesFor(records, field) {
    const unique = new Map();
    for (const item of records.map((row) => valueFor(row, field)).filter((value) => value !== null && value !== undefined && String(value).trim())) {
      const value = String(item).trim().replace(/\s+/g, ' ');
      const key = valueKey(value);
      unique.set(key, unique.has(key) ? preferredName(unique.get(key), value) : value);
    }
    const values = [...unique.values()];
    if (field === 'month') return window.DashboardCharts.sortMonths(values.map((value) => [value, 0])).map(([value]) => value);
    if (field === 'year') return values.sort((a, b) => String(b).localeCompare(String(a), 'en-IN', { numeric: true, sensitivity: 'base' }));
    return values.sort((a, b) => String(a).localeCompare(String(b), 'en-IN', { sensitivity: 'base' }));
  }
  function updateFilterSummary(details) {
    const checked = details.querySelectorAll('input:checked').length;
    const total = details.querySelectorAll('input').length;
    const summary = details.querySelector('[data-filter-summary]');
    summary.textContent = checked ? `${checked} selected` : `All ${total}`;
  }
  function populate(records) {
    const container = document.getElementById('multi-filter-controls');
    const previous = read();
    container.replaceChildren();
    for (const field of fields) {
      const selected = new Set(previous[field].map(valueKey));
      const values = valuesFor(records, field);
      const details = document.createElement('details');
      details.className = 'top-filter';
      details.dataset.topFilter = field;
      details.innerHTML = `<summary><span>${labels[field]}</span><span data-filter-summary></span></summary><div class="top-filter-menu"><div class="top-filter-tools"><span>Select one or more</span><button type="button" data-clear-filter="${field}">Clear</button></div><div class="top-filter-options"></div></div>`;
      const list = details.querySelector('.top-filter-options');
      for (const value of values) {
        const option = document.createElement('label');
        option.className = 'top-filter-option';
        const input = document.createElement('input');
        input.type = 'checkbox'; input.dataset.filter = field; input.value = value; input.checked = selected.has(valueKey(value));
        const text = document.createElement('span'); text.textContent = value;
        option.append(input, text); list.append(option);
      }
      updateFilterSummary(details);
      container.append(details);
    }
  }
  function read() {
    const categoryCount = categoryInputs().filter((input) => input.checked).length;
    const count = document.getElementById('category-selection-count');
    if (count) count.textContent = `${categoryCount} selected`;
    const selection = Object.fromEntries(fields.map((field) => [field, [...document.querySelectorAll(`[data-filter="${field}"]:checked`)].map((input) => input.value)]));
    return { ...selection, categories: categoryInputs().filter((input) => input.checked).map((input) => input.value), showBy: document.getElementById('show-by')?.value || 'revenue' };
  }
  function apply(records) {
    const selected = read();
    const categories = selected.categories.map(categoryKey);
    return records.filter((record) => fields.every((field) => !selected[field].length || selected[field].some((value) => valueKey(value) === valueKey(valueFor(record, field))))
      && (!categories.length || categories.includes(categoryKey(record.category))));
  }
  function clearField(field) {
    document.querySelectorAll(`[data-filter="${field}"]`).forEach((input) => { input.checked = false; });
    const details = document.querySelector(`[data-top-filter="${field}"]`);
    if (details) updateFilterSummary(details);
  }
  function clearCategories() {
    categoryInputs().forEach((input) => { input.checked = false; });
    const count = document.getElementById('category-selection-count');
    if (count) count.textContent = '0 selected';
  }
  function reset() {
    fields.forEach(clearField);
    clearCategories();
    const showBy = document.getElementById('show-by');
    if (showBy) showBy.value = 'revenue';
  }
  document.addEventListener('change', (event) => {
    const input = event.target.closest('[data-filter]');
    if (!input) return;
    const details = input.closest('[data-top-filter]');
    if (details) updateFilterSummary(details);
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-clear-filter]');
    if (button) clearField(button.dataset.clearFilter);
  });
  window.DashboardFilters = { populate, read, apply, clearCategories, reset };
})();
