(() => {
  const fields = ['year', 'month', 'state', 'city', 'salesperson', 'customer', 'category', 'product'];
  let sourceRecords = [];
  const labels = { year: 'Year', month: 'Month', state: 'State', city: 'City', salesperson: 'Salesperson', customer: 'Customer', category: 'Category', product: 'Product' };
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
  function preferredName(current, candidate) {
    const startsUpper = (value) => /^[A-Z]/.test(value);
    return !startsUpper(current) && startsUpper(candidate) ? candidate : current;
  }
  function categoryInputs() { return [...document.querySelectorAll('[data-category-filter]')]; }
  function syncCategoryInputs(source) {
    const key = categoryKey(source.value);
    categoryInputs().forEach((input) => { input.checked = categoryKey(input.value) === key ? source.checked : input.checked; });
    const selected = [...new Map(categoryInputs().filter((input) => input.checked).map((input) => [categoryKey(input.value), input])).values()];
    const count = document.getElementById('category-selection-count');
    if (count) count.textContent = `${selected.length} selected`;
    const details = document.querySelector('[data-top-filter="category"]');
    if (details) updateFilterSummary(details);
  }
  function syncProductInputs(source) {
    document.querySelectorAll('[data-filter="product"]').forEach((input) => { input.checked = input.value === source.value ? source.checked : input.checked; });
    const selected = [...new Set([...document.querySelectorAll('[data-filter="product"]:checked')].map((input) => input.value))];
    const count = document.getElementById('product-selection-count');
    if (count) count.textContent = `${selected.length} selected`;
    const details = document.querySelector('[data-top-filter="product"]');
    if (details) updateFilterSummary(details);
  }
  function syncCustomerInputs(source) {
    const key = valueKey(source.value);
    document.querySelectorAll('[data-filter="customer"]').forEach((input) => {
      if (valueKey(input.value) === key) input.checked = source.checked;
    });
    const selected = [...new Set([...document.querySelectorAll('[data-filter="customer"]:checked')].map((input) => valueKey(input.value)))];
    const count = document.getElementById('customer-selection-count');
    if (count) count.textContent = `${selected.length} selected`;
    const details = document.querySelector('[data-top-filter="customer"]');
    if (details) updateFilterSummary(details);
  }
  function populateSidebarProducts(records, selectedProducts, focusedProducts = null) {
    const list = document.getElementById('sidebar-product-options');
    if (!list) return;
    const selected = new Set(selectedProducts);
    list.replaceChildren();
    const products = Array.isArray(focusedProducts)
      ? [...new Set(focusedProducts.map((value) => String(value).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' }))
      : valuesFor(records, 'product');
    for (const value of products) {
      const option = document.createElement('label');
      option.className = 'sidebar-category-option';
      const input = document.createElement('input');
      input.type = 'checkbox'; input.dataset.filter = 'product'; input.value = value; input.checked = selected.has(String(value));
      const text = document.createElement('span'); text.textContent = value;
      option.append(input, text); list.append(option);
    }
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
      input.type = 'checkbox'; input.dataset.filter = 'customer'; input.value = value; input.checked = selected.has(valueKey(value));
      const text = document.createElement('span'); text.textContent = value;
      option.append(input, text); list.append(option);
    }
  }
  function populateFocusOptions(listId, field, values, selectedValues, distributorType = '') {
    const list = document.getElementById(listId);
    if (!list) return;
    const keyFor = field === 'category' ? categoryKey : valueKey;
    const selected = new Set(selectedValues.map(keyFor));
    const uniqueValues = new Map();
    for (const rawValue of values || []) {
      const value = String(rawValue).trim().replace(/\s+/g, ' ');
      if (value && !uniqueValues.has(keyFor(value))) uniqueValues.set(keyFor(value), value);
    }
    list.replaceChildren();
    if (!uniqueValues.size) {
      const empty = document.createElement('span');
      empty.className = 'sidebar-filter-empty';
      empty.textContent = 'No options available';
      list.append(empty);
      return;
    }
    [...uniqueValues.values()].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' })).forEach((value) => {
      const option = document.createElement('label');
      option.className = 'sidebar-category-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.focusFilter = field;
      if (distributorType) input.dataset.distributorType = distributorType;
      input.value = value;
      input.checked = selected.has(keyFor(value));
      const text = document.createElement('span');
      text.textContent = value;
      option.append(input, text);
      list.append(option);
    });
  }
  function populateSidebarFocus(previous, focusLists = {}) {
    populateFocusOptions('sidebar-focused-state-options', 'state', focusLists.states, previous.focusedStates);
    populateFocusOptions('sidebar-focused-category-options', 'category', focusLists.categories, previous.focusedCategories);
    populateFocusOptions('sidebar-existing-distributor-options', 'distributor', focusLists.existingDistributors, previous.focusedDistributors, 'existing');
    populateFocusOptions('sidebar-target-distributor-options', 'distributor', focusLists.targetDistributors, previous.focusedDistributors, 'target');
    ['state', 'category', 'distributor'].forEach(updateFocusCount);
  }
  function focusKey(field, value) { return field === 'category' ? categoryKey(value) : valueKey(value); }
  function focusedValues(field) {
    return [...new Map([...document.querySelectorAll(`[data-focus-filter="${field}"]:checked`)]
      .map((input) => [focusKey(field, input.value), input.value])).values()];
  }
  function updateFocusCount(field) {
    const countId = `focused-${field}-selection-count`;
    const count = document.getElementById(countId);
    if (count) count.textContent = `${focusedValues(field).length} selected`;
  }
  function clearFocusFilter(field) {
    document.querySelectorAll(`[data-focus-filter="${field}"]`).forEach((input) => { input.checked = false; });
    updateFocusCount(field);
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
    const uniqueValues = new Map();
    for (const value of records.map((row) => valueFor(row, field)).filter((item) => item !== null && item !== undefined && String(item).trim())) {
      const key = field === 'category' ? categoryKey(value) : valueKey(value);
      const label = String(value).trim().replace(/\s+/g, ' ');
      uniqueValues.set(key, uniqueValues.has(key) ? preferredName(uniqueValues.get(key), label) : label);
    }
    const values = [...uniqueValues.values()];
    if (field === 'month') return window.DashboardCharts.sortMonths(values.map((value) => [value, 0])).map(([value]) => value);
    if (field === 'year') return values.sort((a, b) => String(b).localeCompare(String(a), 'en-IN', { numeric: true, sensitivity: 'base' }));
    return values.sort((a, b) => String(a).localeCompare(String(b), 'en-IN', { sensitivity: 'base' }));
  }
  function valuesForFilter(selection, field) {
    const candidates = sourceRecords.filter((record) => fields.every((otherField) => {
      if (otherField === field) return true;
      const selectedValues = otherField === 'category' ? selection.categories : selection[otherField];
      if (!selectedValues.length) return true;
      return selectedValues.some((value) => otherField === 'category'
        ? categoryKey(value) === categoryKey(valueFor(record, otherField))
        : valueKey(value) === valueKey(valueFor(record, otherField)));
    }) && (!selection.focusedStates.length || selection.focusedStates.some((value) => valueKey(value) === valueKey(record.state)))
      && (!selection.focusedCategories.length || selection.focusedCategories.some((value) => categoryKey(value) === categoryKey(record.category)))
      && (!selection.focusedDistributors.length || selection.focusedDistributors.some((value) => valueKey(value) === valueKey(record.distributor || record.customer))));
    const values = valuesFor(candidates, field);
    const key = field === 'category' ? categoryKey : valueKey;
    const map = new Map(values.map((value) => [key(value), value]));
    const ordered = [...map.values()];
    if (field === 'month') return window.DashboardCharts.sortMonths(ordered.map((value) => [value, 0])).map(([value]) => value);
    if (field === 'year') return ordered.sort((a, b) => String(b).localeCompare(String(a), 'en-IN', { numeric: true, sensitivity: 'base' }));
    return ordered.sort((a, b) => String(a).localeCompare(String(b), 'en-IN', { sensitivity: 'base' }));
  }
  function refreshHeaderOptions() {
    const selection = read();
    for (const field of fields) {
      const details = document.querySelector(`[data-top-filter="${field}"]`);
      if (!details) continue;
      const selected = new Set((field === 'category' ? selection.categories : selection[field]).map(field === 'category' ? categoryKey : valueKey));
      const list = details.querySelector('.top-filter-options');
      list.replaceChildren();
      for (const value of valuesForFilter(selection, field)) {
        const option = document.createElement('label'); option.className = 'top-filter-option';
        const input = document.createElement('input'); input.type = 'checkbox'; input.value = value;
        if (field === 'category') { input.dataset.categoryFilter = ''; input.checked = selected.has(categoryKey(value)); }
        else { input.dataset.filter = field; input.checked = selected.has(valueKey(value)); }
        const text = document.createElement('span'); text.textContent = value; option.append(input, text); list.append(option);
      }
      updateFilterSummary(details);
    }
  }
  function updateFilterSummary(details) {
    const checked = details.querySelectorAll('input[type="checkbox"]:checked').length;
    const total = details.querySelectorAll('input[type="checkbox"]').length;
    const summary = details.querySelector('[data-filter-summary]');
    summary.textContent = checked ? `${checked} selected` : `All ${total}`;
  }
  function populate(records, focusedProducts = null, focusedCustomers = null, focusLists = {}) {
    sourceRecords = records;
    const container = document.getElementById('multi-filter-controls');
    const previous = read();
    container.replaceChildren();
    for (const field of fields) {
      const selected = new Set(field === 'category' ? previous.categories.map(categoryKey) : previous[field]);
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
        input.type = 'checkbox';
        if (field === 'category') {
          input.dataset.categoryFilter = '';
          input.value = value;
          input.checked = selected.has(categoryKey(value));
        } else {
          input.dataset.filter = field;
          input.value = value;
          input.checked = selected.has(String(value));
        }
        const text = document.createElement('span'); text.textContent = value;
        option.append(input, text); list.append(option);
      }
      updateFilterSummary(details);
      container.append(details);
    }
    populateSidebarProducts(records, previous.product, focusedProducts);
    populateSidebarCustomers(records, previous.customer, focusedCustomers);
    populateSidebarFocus(previous, focusLists);
    refreshHeaderOptions();
    const productCount = document.getElementById('product-selection-count');
    if (productCount) productCount.textContent = `${previous.product.length} selected`;
    const customerCount = document.getElementById('customer-selection-count');
    if (customerCount) customerCount.textContent = `${previous.customer.length} selected`;
  }
  function read() {
    const selectedCategories = [...new Map(categoryInputs().filter((input) => input.checked).map((input) => [categoryKey(input.value), input.value])).values()];
    const count = document.getElementById('category-selection-count');
    if (count) count.textContent = `${selectedCategories.length} selected`;
    const selection = Object.fromEntries(fields.filter((field) => field !== 'category').map((field) => [field, [...new Set([...document.querySelectorAll(`[data-filter="${field}"]:checked`)].map((input) => input.value))]]));
    const customerCount = document.getElementById('customer-selection-count');
    if (customerCount) customerCount.textContent = `${selection.customer.length} selected`;
    return {
      ...selection,
      categories: selectedCategories,
      focusedStates: focusedValues('state'),
      focusedCategories: focusedValues('category'),
      focusedDistributors: focusedValues('distributor')
    };
  }
  function apply(records) {
    const selected = read();
    const categories = selected.categories.map(categoryKey);
    const focusedStates = selected.focusedStates.map(valueKey);
    const focusedCategories = selected.focusedCategories.map(categoryKey);
    const focusedDistributors = selected.focusedDistributors.map(valueKey);
    return records.filter((record) => fields.filter((field) => field !== 'category').every((field) => !selected[field].length || selected[field].some((value) => valueKey(value) === valueKey(valueFor(record, field))))
      && (!categories.length || categories.includes(categoryKey(record.category)))
      && (!focusedStates.length || focusedStates.includes(valueKey(record.state)))
      && (!focusedCategories.length || focusedCategories.includes(categoryKey(record.category)))
      && (!focusedDistributors.length || focusedDistributors.includes(valueKey(record.distributor || record.customer))));
  }
  function clearField(field) {
    if (field === 'category') { clearCategories(); return; }
    document.querySelectorAll(`[data-filter="${field}"]`).forEach((input) => { input.checked = false; });
    if (field === 'product') {
      const count = document.getElementById('product-selection-count');
      if (count) count.textContent = '0 selected';
    }
    if (field === 'customer') {
      const count = document.getElementById('customer-selection-count');
      if (count) count.textContent = '0 selected';
    }
    const details = document.querySelector(`[data-top-filter="${field}"]`);
    if (details) updateFilterSummary(details);
  }
  function clearCategories() {
    categoryInputs().forEach((input) => { input.checked = false; });
    const count = document.getElementById('category-selection-count');
    if (count) count.textContent = '0 selected';
    const details = document.querySelector('[data-top-filter="category"]');
    if (details) updateFilterSummary(details);
  }
  function clearFocusedFilters() {
    ['state', 'category', 'distributor'].forEach(clearFocusFilter);
  }
  function reset() {
    fields.forEach(clearField);
    clearCategories();
    clearFocusedFilters();
    document.querySelectorAll('[data-show-by]').forEach((select) => { select.value = select.dataset.defaultMetric || 'revenue'; });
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
  document.addEventListener('change', (event) => {
    const focusInput = event.target.closest('[data-focus-filter]');
    if (focusInput) {
      if (focusInput.dataset.focusFilter === 'distributor') {
        const key = valueKey(focusInput.value);
        document.querySelectorAll('[data-focus-filter="distributor"]').forEach((input) => {
          if (valueKey(input.value) === key) input.checked = focusInput.checked;
        });
      }
      updateFocusCount(focusInput.dataset.focusFilter);
      refreshHeaderOptions();
      return;
    }
    const category = event.target.closest('[data-category-filter]');
    if (category) { syncCategoryInputs(category); refreshHeaderOptions(); return; }
    const input = event.target.closest('[data-filter]');
    if (!input) return;
    if (input.matches('[data-filter="product"]')) syncProductInputs(input);
    if (input.matches('[data-filter="customer"]')) syncCustomerInputs(input);
    const details = input.closest('[data-top-filter]');
    if (details) updateFilterSummary(details);
    refreshHeaderOptions();
  });
  document.addEventListener('click', (event) => {
    const clickedFilter = event.target.closest('.top-filter');
    document.querySelectorAll('.top-filter[open]').forEach((details) => {
      if (details !== clickedFilter) details.open = false;
    });
    const focusButton = event.target.closest('[data-clear-focus-filter]');
    if (focusButton) {
      const field = focusButton.dataset.clearFocusFilter;
      clearFocusFilter(field);
      document.querySelector(`[data-focus-filter="${field}"]`)?.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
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
