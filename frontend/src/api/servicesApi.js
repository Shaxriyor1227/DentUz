import apiClient from './client';
import { fetchAllPages } from './fetchAllPages';

// Codes accepted by the backend.
export const SERVICE_CATEGORIES = [
  'therapy', 'surgery', 'orthopedics', 'orthodontics', 'periodontics', 'hygiene', 'diagnostics', 'other'
];

const toService = (s) => ({ ...s, price: Number(s.price) || 0 });

export const servicesApi = {
  async getAll() {
    return (await fetchAllPages('/services')).map(toService);
  },

  async create(serviceData) {
    const res = await apiClient.post('/services', serviceData);
    return toService(res.data);
  },

  async update(id, serviceData) {
    const res = await apiClient.put(`/services/${id}`, serviceData);
    return toService(res.data);
  },

  async delete(id) {
    await apiClient.delete(`/services/${id}`);
  }
};

export default servicesApi;
