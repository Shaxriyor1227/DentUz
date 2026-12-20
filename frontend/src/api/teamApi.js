import apiClient from './client';
import { fetchAllPages } from './fetchAllPages';

const toMember = (m) => ({
  ...m,
  initials: (m.name || '')
    .replace(/^Dr\.?\s+/i, '')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .substring(0, 2)
    .toUpperCase(),
  roleType: m.role,
  // Appointments, records and plans reference the Doctor profile, not the user account.
  doctorId: m.doctorProfile?.id || null
});

export const teamApi = {
  async getTeam() {
    const rows = await fetchAllPages('/team');
    return rows.map(toMember);
  },

  /** Resolves to { member, temporaryPassword }; the password is returned only once. */
  async addMember(member) {
    const res = await apiClient.post('/team', member);
    return { member: toMember(res.data), temporaryPassword: res.temporaryPassword || res.data?.temporaryPassword || null };
  },

  async removeMember(memberId) {
    await apiClient.delete(`/team/${memberId}`);
  },

  async resetPassword(memberId) {
    return apiClient.post(`/team/${memberId}/reset-password`);
  }
};
