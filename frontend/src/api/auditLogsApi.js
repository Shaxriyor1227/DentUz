import apiClient from './client';
import { toQuery } from './fetchAllPages';

export const auditLogsApi = {
  /** params: page, limit, action, resource, search, startDate, endDate */
  async getAuditLogs(params = {}) {
    return apiClient.get(`/audit-logs${toQuery(params)}`);
  }
};
