import apiClient from './client';

// The backend returns at most 100 rows per page.
const PAGE_SIZE = 100;

export function toQuery(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.append(key, value);
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

/** Loads every page of a paginated list endpoint. */
export async function fetchAllPages(endpoint, params = {}) {
  const load = (page) => apiClient.get(`${endpoint}${toQuery({ ...params, page, limit: PAGE_SIZE })}`);
  const first = await load(1);
  const rows = [...(first.data || [])];
  for (let page = 2; page <= (first.totalPages || 1); page += 1) {
    const next = await load(page);
    rows.push(...(next.data || []));
  }
  return rows;
}
