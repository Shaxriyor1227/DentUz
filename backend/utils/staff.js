const { Op } = require('sequelize');
const { User, Doctor, MedicalRecord, LabOrder, TreatmentPlan, Appointment, sequelize } = require('../models');
const { STAFF_ROLES } = require('../validations/userValidation');
const { generateTempPassword } = require('./password');

const httpError = (status, message) => Object.assign(new Error(message), { status });

async function assertIdentityFree({ email, username }, exceptId = null) {
  const or = [];
  if (email) or.push({ email });
  if (username) or.push({ username });
  if (!or.length) return;
  const where = { [Op.or]: or };
  if (exceptId) where.id = { [Op.ne]: exceptId };
  if (await User.findOne({ where, attributes: ['id'] })) {
    throw httpError(409, 'Bu email yoki login allaqachon mavjud');
  }
}

const normalizeIdentity = (data) => {
  if (data.email) data.email = data.email.trim().toLowerCase();
  if (data.username !== undefined) data.username = data.username ? data.username.trim().toLowerCase() : null;
  return data;
};

async function ensureDoctorProfile(user, transaction) {
  if (user.role !== 'doctor') return;
  await Doctor.findOrCreate({
    where: { userId: user.id },
    defaults: { clinicId: user.clinicId, specialization: user.title || 'Stomatolog', cabinetNumber: 1 },
    transaction,
  });
}

/** Creates a clinic employee. Owner and superadmin accounts are created only by the platform. */
async function createStaff(req, { allowOwner = false, mustChangePassword = false } = {}) {
  if (!req.clinicId) throw httpError(400, 'Klinika tanlanmagan');
  const data = normalizeIdentity({ ...req.body, role: req.body.role || 'receptionist' });
  if (!STAFF_ROLES.includes(data.role) && !(allowOwner && data.role === 'owner')) {
    throw httpError(403, "Bu rolni faqat DentUz administratori bera oladi");
  }
  await assertIdentityFree(data);

  const temporaryPassword = data.password ? null : generateTempPassword();
  const user = await sequelize.transaction(async (transaction) => {
    const created = await User.create({
      ...data,
      password: data.password || temporaryPassword,
      mustChangePassword: mustChangePassword || Boolean(temporaryPassword),
      clinicId: req.clinicId,
    }, { transaction });
    await ensureDoctorProfile(created, transaction);
    return created;
  });
  return { user, temporaryPassword };
}

/** Updates a clinic employee without letting the role climb to owner or superadmin. */
async function updateStaff(req, user) {
  const data = normalizeIdentity({ ...req.body });
  delete data.clinicId;
  if (data.role && data.role !== user.role) {
    if (user.role === 'owner' || user.role === 'superadmin') throw httpError(403, "Klinika egasining rolini o'zgartirib bo'lmaydi");
    if (!STAFF_ROLES.includes(data.role)) throw httpError(403, "Bu rolni faqat DentUz administratori bera oladi");
  }
  if (data.isActive === false && req.user?.id === user.id) throw httpError(403, "O'z hisobingizni bloklay olmaysiz");
  await assertIdentityFree(data, user.id);
  if (data.password || data.isActive === false) data.refreshToken = null; // end open sessions

  await sequelize.transaction(async (transaction) => {
    await user.update(data, { transaction });
    await ensureDoctorProfile(user, transaction);
  });
  return user;
}

/**
 * Deletes an account. The database cascades from doctors to medical records, so a doctor
 * with clinical history is never deleted: the account has to be blocked instead.
 */
async function removeStaff(user) {
  const doctor = await Doctor.findOne({ where: { userId: user.id }, attributes: ['id'] });
  if (doctor) {
    const where = { doctorId: doctor.id };
    const counts = await Promise.all([MedicalRecord, LabOrder, TreatmentPlan, Appointment].map((m) => m.count({ where })));
    if (counts.some(Boolean)) {
      throw httpError(409, "Bu shifokorga bemor yozuvlari bog'langan, shuning uchun o'chirib bo'lmaydi. Uning hisobini bloklang.");
    }
  }
  await user.destroy();
}

module.exports = { createStaff, updateStaff, removeStaff };
