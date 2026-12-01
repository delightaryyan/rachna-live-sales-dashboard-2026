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
  function updateSelectionCount(field, count) {
    const element = document.getElementById(`${field}-selection-count`);
    if (element) element.textContent = `${count} selected`;
  }
  function populateSidebarProducts(records, selectedProducts, focusedProducts = null) {
    const list = document.getElementById('sidebar-product-options');
    if (!list) return;
    const selected = new Set(selectedProducts.map(valueKey));
    list.replaceChildren();
    const products = Array.isArray(focusedProducts)
      ? [...new Set(focusedProducts.map((value) => String(value).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' }))
      : valuesFor(records, 'product');
    for (const value of products) {
      const option = document.createElement('label');
      option.className = 'sidebar-category-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.filter = 'product';
      input.value = value;
      input.checked = selected.has(valueKey(value));
      const text = document.createElement('span');
      text.textContent = value;
      option.append(input, text);
      list.append(option);
    }
    updateSelectionCount('product', selected.size);
  }
  function populateSidebarCustomers(records, selectedCustomers, focusedCustomers = null) {
    const list = document.getElementById('sidebar-customer-options');
    if (!list) return;
    const selected = new Set(selectedCustomers.map(valueKey));
    list.replaceChildren();
    const customers = Array.isArray(focusedCustomers)
      ? [...new Set(focusedCustomers.map((value) => String(value).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' }))
      : valuesFor(records, 'customer');
    for (const value of customers) {
      const option = document.createElement('label');
      option.className = 'sidebar-category-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.filter = 'customer';
      input.value = value;
      input.checked = selected.has(valueKey(value));
      const text = document.createElement('span');
      text.textContent = value;
      option.append(input, text);
      list.append(option);
    }
    updateSelectionCount('customer', selected.size);
  }
  function syncProductInputs(source) {
    const key = valueKey(source.value);
    document.querySelectorAll('[data-filter="product"]').forEach((input) => {
      if (valueKey(input.value) === key) input.checked = source.checked;
    });
    const selected = new Set([...document.querySelectorAll('[data-filter="product"]:checked')].map((input) => valueKey(input.value)));
    updateSelectionCount('product', selected.size);
    const details = document.querySelector('[data-top-filter="product"]');
    if (details) updateFilterSummary(details);
  }
  function syncCustomerInputs(source) {
    const key = valueKey(source.value);
    document.querySelectorAll('[data-filter="customer"]').forEach((input) => {
      if (valueKey(input.value) === key) input.checked = source.checked;
    });
    const selected = new Set([...document.querySelectorAll('[data-filter="customer"]:checked')].map((input) => valueKey(input.value)));
    updateSelectionCount('customer', selected.size);
    const details = document.querySelector('[data-top-filter="customer"]');
    if (details) updateFilterSummary(details);
  }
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
    const checked = details.querySelectorAll('input[type="checkbox"]:checked').length;
    const total = details.querySelectorAll('input[type="checkbox"]').length;
    const summary = details.querySelector('[data-filter-summary]');
    summary.textContent = checked ? `${checked} selected` : `All ${total}`;
  }
  function populate(records, focusedProducts = null, focusedCustomers = null) {
    const container = document.getElementById('multi-filter-controls');
    const previous = read();
    container.replaceChildren();
    for (const field of fields) {
      const selected = new Set(previous[field].map(valueKey));
      // Top filters include every value in the current user's data; focused lists
      // remain exclusive to the corresponding sidebar sections below.
      const values = valuesFor(records, field);
      const details = document.createElement('details');
      details.className = 'top-filter';
      details.dataset.topFilter = field;
      details.innerHTML = `<summary><span>${labels[field]}</span><span data-filter-summary></span></summary><div class="top-filter-menu"><div class="top-filter-tools"><span>Select one or more</span><button type="button" data-clear-filter="${field}">Clear</button></div><input class="top-filter-search" type="search" placeholder="Search ${labels[field]}…" aria-label="Search ${labels[field]} options"><small class="top-filter-no-results" hidden>No matching options</small><div class="top-filter-options"></div></div>`;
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
    populateSidebarProducts(records, previous.product, focusedProducts);
    populateSidebarCustomers(records, previous.customer, focusedCustomers);
  }
  document.addEventListener('input', (event) => {
    const search = event.target.closest('.top-filter-search');
    if (!search) return;
    const query = search.value.trim().toLocaleLowerCase('en-IN');
    const options = [...search.parentElement.querySelectorAll('.top-filter-option')];
    let visible = 0;
    for (const option of options) {
      option.hidden = !option.textContent.toLocaleLowerCase('en-IN').includes(query);
      if (!option.hidden) visible += 1;
    }
    search.parentElement.querySelector('.top-filter-no-results').hidden = visible > 0;
  });
  function read() {
    const selection = Object.fromEntries(fields.map((field) => [field, [...new Map([...document.querySelectorAll(`[data-filter="${field}"]:checked`)].map((input) => [valueKey(input.value), input.value])).values()]]));
    const categories = [...new Map(categoryInputs().filter((input) => input.checked).map((input) => [categoryKey(input.value), input.value])).values()];
    updateSelectionCount('category', categories.length);
    updateSelectionCount('product', selection.product.length);
    updateSelectionCount('customer', selection.customer.length);
    return { ...selection, categories };
  }
  function apply(records) {
    const selected = read();
    const categories = selected.categories.map(categoryKey);
    return records.filter((record) => fields.every((field) => !selected[field].length || selected[field].some((value) => valueKey(value) === valueKey(valueFor(record, field))))
      && (!categories.length || categories.includes(categoryKey(record.category))));
  }
  function clearField(field) {
    if (field === 'category') { clearCategories(); return; }
    document.querySelectorAll(`[data-filter="${field}"]`).forEach((input) => { input.checked = false; });
    if (field === 'product' || field === 'customer') updateSelectionCount(field, 0);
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
    document.querySelectorAll('[data-show-by]').forEach((select) => {
      select.value = select.dataset.defaultMetric || 'revenue';
    });
  }
  document.addEventListener('change', (event) => {
    const input = event.target.closest('[data-filter]');
    if (!input) return;
    if (input.matches('[data-filter="product"]')) syncProductInputs(input);
    if (input.matches('[data-filter="customer"]')) syncCustomerInputs(input);
    const details = input.closest('[data-top-filter]');
    if (details) updateFilterSummary(details);
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-clear-filter]');
    if (!button) return;
    const field = button.dataset.clearFilter;
    clearField(field);
    const input = field === 'category'
      ? categoryInputs()[0]
      : document.querySelector(`[data-filter="${field}"]`);
    input?.dispatchEvent(new Event('change', { bubbles: true }));
  });
  window.DashboardFilters = { populate, read, apply, clearCategories, reset };
})();
