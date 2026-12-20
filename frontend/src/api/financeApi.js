import apiClient from './client';
import { fetchAllPages, toQuery } from './fetchAllPages';

export const PAYMENT_METHODS = ['Naqd', 'Payme', 'Click', 'Uzcard', 'Humo', 'Bank'];

// Money columns are BIGINT, which the API returns as strings.
const toInvoice = (inv) => {
  const amount = Number(inv.amount) || 0;
  const paidAmount = inv.status === 'paid' ? amount : Number(inv.paidAmount) || 0;
  return {
    ...inv,
    patient: inv.patient || inv.patientRecord?.name || '',
    amount,
    paidAmount,
    debt: inv.status === 'cancelled' ? 0 : amount - paidAmount
  };
};

export const financeApi = {
  /** weekly adds the revenue of each day of the current week. */
  async getStats(period = 'this_month', { weekly = false } = {}) {
    const res = await apiClient.get(`/finance/stats${toQuery({ period, weekly: weekly ? 1 : undefined })}`);
    return res.data;
  },

  async getInvoices({ period, search, status, patientId } = {}) {
    const rows = await fetchAllPages('/finance/invoices', {
      period,
      search,
      patientId,
      status: status === 'all' ? undefined : status
    });
    return rows.map(toInvoice);
  },

  async createInvoice(invoiceData) {
    const res = await apiClient.post('/finance/invoices', invoiceData);
    return toInvoice(res.data);
  },

  async updateStatus(id, status, method) {
    const res = await apiClient.patch(`/finance/invoices/${encodeURIComponent(id)}/status`, { status, method });
    return res.data;
  },

  /** Records money received. With an invoiceId the invoice balance follows it. */
  async createPayment(payment) {
    const res = await apiClient.post('/payments', payment);
    return res.data;
  }
};
