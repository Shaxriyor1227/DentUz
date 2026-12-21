import apiClient from './client';
import { fetchAllPages } from './fetchAllPages';

// Codes accepted by the backend.
export const INVENTORY_CATEGORIES = ['consumable', 'implant', 'ortho', 'instrument', 'medication', 'hygiene', 'other'];
export const INVENTORY_UNITS = ['dona', 'quti', 'flakon', 'gramm', 'millilitr', 'komplekt'];

// DECIMAL and BIGINT columns come back as strings.
const toItem = (item) => ({
  ...item,
  quantity: Number(item.quantity) || 0,
  minQuantity: Number(item.minQuantity) || 0,
  costPrice: Number(item.costPrice) || 0
});

export const isLowStock = (item) => item.quantity <= item.minQuantity;

export const inventoryApi = {
  async getAll() {
    return (await fetchAllPages('/inventory')).map(toItem);
  },

  async create(data) {
    const res = await apiClient.post('/inventory', data);
    return toItem(res.data);
  },

  async update(id, data) {
    const res = await apiClient.put(`/inventory/${id}`, data);
    return toItem(res.data);
  },

  /** Adds (positive) or removes (negative) stock; the server refuses to go below zero. */
  async adjust(id, delta) {
    const res = await apiClient.patch(`/inventory/${id}/adjust`, { delta });
    return toItem(res.data);
  },

  async remove(id) {
    await apiClient.delete(`/inventory/${id}`);
  }
};

export default inventoryApi;
