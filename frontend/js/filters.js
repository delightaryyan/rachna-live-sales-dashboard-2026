(() => {
  const fields = ['month', 'category', 'state', 'salesperson', 'customer', 'product'];
  function valuesFor(records, field) {
    return [...new Set(records.map((row) => row[field]).filter((value) => value !== null && value !== undefined && String(value).trim()))]
      .sort((a, b) => String(a).localeCompare(String(b), 'en-IN', { sensitivity: 'base' }));
  }
  function populate(records) {
    for (const field of fields) {
      const select = document.querySelector(`[data-filter="${field}"]`);
      const selected = select.value;
      const title = field.charAt(0).toUpperCase() + field.slice(1);
      const allLabel = field === 'salesperson' ? 'salespeople' : field === 'category' ? 'categories' : `${title.toLowerCase()}s`;
      select.replaceChildren(new Option(`All ${allLabel}`, ''));
      const values = valuesFor(records, field);
      const sortedValues = field === 'month'
        ? window.DashboardCharts.sortMonths(values.map((value) => [value, 0])).map(([value]) => value)
        : values;
      for (const value of sortedValues) select.add(new Option(value, value));
      if ([...select.options].some((option) => option.value === selected)) select.value = selected;
    }
  }
  function read() {
    return Object.fromEntries(fields.map((field) => [field, document.querySelector(`[data-filter="${field}"]`).value]));
  }
  function apply(records) {
    const selected = read();
    return records.filter((record) => fields.every((field) => !selected[field] || record[field] === selected[field]));
  }
  function reset() {
    fields.forEach((field) => { document.querySelector(`[data-filter="${field}"]`).value = ''; });
  }
  window.DashboardFilters = { populate, read, apply, reset };
})();
