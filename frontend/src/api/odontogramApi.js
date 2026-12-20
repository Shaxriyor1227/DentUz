import apiClient from './client';

const toothNames = {
  18: "Uchinchi yuqori o'ng aql tishi (Molar 3)",
  17: "Ikkinchi yuqori o'ng oziq tish (Molar 2)",
  16: "Birinchi yuqori o'ng oziq tish (Molar 1)",
  15: "Ikkinchi yuqori o'ng kichik oziq (Premolar 2)",
  14: "Birinchi yuqori o'ng kichik oziq (Premolar 1)",
  13: "Yuqori o'ng qoziq tish (Canine)",
  12: "Yuqori o'ng lateral kurak tish (Incisor 2)",
  11: "Markaziy yuqori o'ng kurak tish (Incisor 1)",
  21: "Markaziy yuqori chap kurak tish (Incisor 1)",
  22: "Yuqori chap lateral kurak tish (Incisor 2)",
  23: "Yuqori chap qoziq tish (Canine)",
  24: "Birinchi yuqori chap kichik oziq (Premolar 1)",
  25: "Ikkinchi yuqori chap kichik oziq (Premolar 2)",
  26: "Birinchi yuqori chap oziq tish (Molar 1)",
  27: "Ikkinchi yuqori chap oziq tish (Molar 2)",
  28: "Uchinchi yuqori chap aql tishi (Molar 3)",
  48: "Uchinchi pastki o'ng aql tishi (Molar 3)",
  47: "Ikkinchi pastki o'ng oziq tish (Molar 2)",
  46: "Birinchi pastki o'ng oziq tish (Molar 1)",
  45: "Ikkinchi pastki o'ng kichik oziq (Premolar 2)",
  44: "Birinchi pastki o'ng kichik oziq (Premolar 1)",
  43: "Pastki o'ng qoziq tish (Canine)",
  42: "Pastki o'ng lateral kurak tish (Incisor 2)",
  41: "Markaziy pastki o'ng kurak tish (Incisor 1)",
  31: "Markaziy pastki chap kurak tish (Incisor 1)",
  32: "Pastki chap lateral kurak tish (Incisor 2)",
  33: "Pastki chap qoziq tish (Canine)",
  34: "Birinchi pastki chap kichik oziq (Premolar 1)",
  35: "Ikkinchi pastki chap kichik oziq (Premolar 2)",
  36: "Birinchi pastki chap oziq tish (Molar 1)",
  37: "Ikkinchi pastki chap oziq tish (Molar 2)",
  38: "Uchinchi pastki chap aql tishi (Molar 3)"
};

const allToothIds = [
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
  48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38
];

const HEALTHY_SURFACES = {
  occlusal: 'healthy',
  mesial: 'healthy',
  distal: 'healthy',
  buccal: 'healthy',
  lingual: 'healthy'
};

/** A chart with nothing recorded yet. */
export function getCleanChart() {
  return Object.fromEntries(
    allToothIds.map((id) => [
      id,
      {
        id: String(id),
        name: toothNames[id],
        status: 'healthy',
        diagnosis: '',
        plan: '',
        surfaces: { ...HEALTHY_SURFACES },
        history: []
      }
    ])
  );
}

// Older charts keep the state in `condition` and the remark in `notes`.
const LEGACY_STATUS = { filled: 'treated', extracted: 'missing' };
function normalizeTooth({ condition, notes, ...tooth }) {
  return {
    ...tooth,
    status: tooth.status || LEGACY_STATUS[condition] || condition || 'healthy',
    diagnosis: tooth.diagnosis || notes || ''
  };
}

export const odontogramApi = {
  async getChart(patientId) {
    const chart = getCleanChart();
    if (!patientId) return chart;

    const res = await apiClient.get(`/odontogram/${encodeURIComponent(patientId)}`);
    Object.entries(res.data?.teeth || {}).forEach(([id, tooth]) => {
      if (chart[id]) chart[id] = { ...chart[id], ...normalizeTooth(tooth) };
    });
    return chart;
  },

  async updateTooth(patientId, toothId, tooth, previousStatus) {
    if (!patientId) throw new Error('Bemor tanlanmagan');
    await apiClient.put(`/odontogram/${encodeURIComponent(patientId)}`, {
      teeth: { [toothId]: tooth },
      changedTooth: Number(toothId),
      previousCondition: previousStatus || null,
      newCondition: tooth.status || null,
      notes: tooth.plan || null
    });
    return tooth;
  }
};
