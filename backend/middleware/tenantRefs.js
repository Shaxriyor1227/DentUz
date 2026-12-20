const { Op } = require('sequelize');
const { Patient, Doctor, Appointment, Invoice } = require('../models');
const { withTenantScope } = require('../utils/tenantScope');

const REFS = [
  ['patientId', Patient, 'Bemor'],
  ['doctorId', Doctor, 'Shifokor'],
  ['appointmentId', Appointment, 'Qabul'],
  ['invoiceId', Invoice, 'Hisob-faktura'],
];

/**
 * Returns an error message when the body points to a record of another clinic.
 * Responses include linked records, so an unchecked id would expose foreign data.
 */
async function findForeignRef(req) {
  if (!req.body || typeof req.body !== 'object') return null;

  for (const [field, model, label] of REFS) {
    const value = req.body[field];
    if (!value) continue;
    if (typeof value !== 'string') return `${label} identifikatori noto'g'ri`;

    const ids = field === 'patientId'
      ? [value, value.startsWith('P-') ? value.slice(2) : `P-${value}`]
      : [value];
    const found = await model.findOne({
      where: withTenantScope(req, { id: { [Op.in]: ids } }),
      attributes: ['id'],
    });
    if (!found) return `${label} topilmadi yoki ushbu klinikaga tegishli emas`;
  }
  return null;
}

const verifyTenantRefs = async (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method) || req.tenantRefsChecked) return next();
  try {
    const message = await findForeignRef(req);
    if (message) return res.status(404).json({ success: false, message });
    req.tenantRefsChecked = true;
    return next();
  } catch (err) {
    // e.g. a doctorId that is not a UUID
    if (err.name === 'SequelizeDatabaseError') {
      return res.status(400).json({ success: false, message: "Identifikator noto'g'ri formatda" });
    }
    return next(err);
  }
};

module.exports = { verifyTenantRefs, findForeignRef };
