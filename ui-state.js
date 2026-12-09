/* Small, dependency-free view-state helpers. Drafts stay in this page's memory. */
function normalizeMobile(value) {
  const digits = String(value).replace(/[૦-૯०-९]/g, digit => {
    const code = digit.charCodeAt(0);
    return String(code - (code >= 0x0ae6 ? 0x0ae6 : 0x0966));
  });
  const phone = digits.replace(/[\s()-]/g, '').replace(/^\+91/, '');
  return /^[6-9][0-9]{9}$/.test(phone) ? phone : '';
}

function captureFields(container) {
  return [...container.querySelectorAll('input[name],select[name],textarea[name]')].map(field => ({
    name: field.name,
    form: field.form?.id || '',
    type: field.type,
    value: field.value,
    checked: field.checked,
    files: field.type === 'file' ? [...field.files] : []
  }));
}

function restoreFields(container, fields) {
  let missingFiles = false;
  for (const saved of fields) {
    // Query again after each select: a choice may recreate dependent fields.
    const field = [...container.querySelectorAll('input[name],select[name],textarea[name]')]
      .find(item => item.name === saved.name && (item.form?.id || '') === saved.form);
    if (!field) continue;
    if (saved.type === 'file') {
      if (!saved.files.length) continue;
      try {
        const transfer = new DataTransfer();
        saved.files.forEach(file => transfer.items.add(file));
        field.files = transfer.files;
      } catch { missingFiles = true; }
    } else if (['checkbox', 'radio'].includes(saved.type)) field.checked = saved.checked;
    else field.value = saved.value;
    if (field.tagName === 'SELECT') field.dispatchEvent(new Event('change', {bubbles: true}));
  }
  // Sync field-level UI (OTP slots and counters) only after all values are back.
  for (const field of container.querySelectorAll('input[name],select[name],textarea[name]')) {
    if (fields.some(saved => saved.name === field.name && saved.form === (field.form?.id || ''))) {
      field.dispatchEvent(new Event('input', {bubbles: true}));
    }
  }
  return {missingFiles};
}

function captureViewState(container) {
  return {
    route: location.hash,
    fields: captureFields(container),
    details: [...container.querySelectorAll('details')].map(detail => detail.open),
    scrollY: window.scrollY
  };
}

function restoreViewState(container, saved) {
  if (!saved || saved.route !== location.hash) return {missingFiles: false};
  const result = restoreFields(container, saved.fields);
  [...container.querySelectorAll('details')].forEach((detail, index) => { detail.open = !!saved.details[index]; });
  container.dispatchEvent(new Event('input', {bubbles: true}));
  return result;
}
