import apiClient from './client';
import { fetchAllPages } from './fetchAllPages';

export const appointmentsApi = {
  /** params: search, status, doctorId, patientId, date, dateFrom, dateTo */
  async getAll(params = {}) {
    return fetchAllPages('/appointments', params);
  },

  async getToday() {
    const res = await apiClient.get('/appointments/today');
    return res.data || [];
  },

  async update(id, updates) {
    const res = await apiClient.put(`/appointments/${encodeURIComponent(id)}`, updates);
    return res.data;
  },

  async create(newApt) {
    const res = await apiClient.post('/appointments', newApt);
    return res.data;
  },

  async delete(id) {
    await apiClient.delete(`/appointments/${encodeURIComponent(id)}`);
  }
};
