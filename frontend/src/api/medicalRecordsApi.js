import apiClient from './client';
import { fetchAllPages } from './fetchAllPages';

export const medicalRecordsApi = {
  async getByPatient(patientId) {
    return fetchAllPages('/medical-records', { patientId });
  },

  async create(recordData) {
    const res = await apiClient.post('/medical-records', recordData);
    return res.data;
  },

  /** Stores an X-ray or document as a record with one attachment. */
  async uploadFile({ patientId, doctorId, title, file }) {
    const form = new FormData();
    form.append('patientId', patientId);
    form.append('doctorId', doctorId);
    form.append('diagnosis', title);
    form.append('attachments', file);
    const res = await apiClient.post('/medical-records', form);
    return res.data;
  },

  async getFile(recordId, fileId) {
    return apiClient.get(
      `/medical-records/${encodeURIComponent(recordId)}/files/${encodeURIComponent(fileId)}`,
      { asBlob: true }
    );
  }
};

export default medicalRecordsApi;
