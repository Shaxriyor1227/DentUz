import apiClient from './client';
import { fetchAllPages, toQuery } from './fetchAllPages';

export const patientsApi = {
  async getAll({ search = '', filter = 'all', page = 1, pageSize = 30 } = {}) {
    const res = await apiClient.get(`/patients${toQuery({ page, limit: pageSize, filter, search })}`);
    const items = res.data || [];
    const total = res.total ?? items.length;
    return {
      items,
      data: items,
      total,
      fullFilteredCount: total,
      page,
      pageSize: res.limit || pageSize,
      totalPages: res.totalPages || 1,
      allTotalCount: res.allTotalCount ?? total,
      counts: res.counts || { all: total, today: 0, scheduled: 0, debtor: 0 }
    };
  },

  /** Every patient matching the filter, for exports and pickers. */
  async getEvery({ search = '', filter = 'all' } = {}) {
    return fetchAllPages('/patients', { search, filter });
  },

  /** Returns null when the patient does not exist in this clinic. */
  async getById(id) {
    try {
      const res = await apiClient.get(`/patients/${encodeURIComponent(id)}`);
      return res.data || null;
    } catch (err) {
      if (err?.status === 404) return null;
      throw err;
    }
  },

  async create(newPatient) {
    const res = await apiClient.post('/patients', newPatient);
    return res.data;
  },

  async update(id, updates) {
    const res = await apiClient.put(`/patients/${encodeURIComponent(id)}`, updates);
    return res.data;
  }
};
