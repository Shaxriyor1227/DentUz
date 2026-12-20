const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

/** Copy of a record whose text fields are safe to place into generated HTML documents. */
export const escapeRecord = (record) =>
  Object.fromEntries(
    Object.entries(record || {}).map(([key, value]) => [key, typeof value === 'string' ? escapeHtml(value) : value])
  );
