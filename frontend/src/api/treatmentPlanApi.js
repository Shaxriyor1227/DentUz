import apiClient from './client';
import { fetchAllPages } from './fetchAllPages';

export const treatmentPlanApi = {
  /** Newest plan first. */
  async getByPatient(patientId) {
    return fetchAllPages('/treatment-plans', { patientId });
  },

  async create(planData) {
    const res = await apiClient.post('/treatment-plans', planData);
    return res.data;
  },

  async update(id, planData) {
    const res = await apiClient.put(`/treatment-plans/${encodeURIComponent(id)}`, planData);
    return res.data;
  }
};

export default treatmentPlanApi;
