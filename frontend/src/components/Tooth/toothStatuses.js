/** Every state a tooth can have; `id` is stored in the chart and names the odontogram.conditions label. */
export const TOOTH_STATUSES = [
  { id: 'healthy', color: '#64748B', bg: 'rgba(100, 116, 139, 0.1)' },
  { id: 'caries', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)' },
  { id: 'treated', color: '#10B981', bg: 'rgba(16, 185, 129, 0.12)' },
  { id: 'rootCanal', color: '#8B5CF6', bg: 'rgba(139, 92, 246, 0.12)' },
  { id: 'crown', color: '#2563EB', bg: 'rgba(37, 99, 235, 0.12)' },
  { id: 'implant', color: '#0891B2', bg: 'rgba(8, 145, 178, 0.12)' },
  { id: 'missing', color: '#64748B', bg: 'rgba(100, 116, 139, 0.1)' }
];

export const getToothStatus = (id) => TOOTH_STATUSES.find((status) => status.id === id) || TOOTH_STATUSES[0];
