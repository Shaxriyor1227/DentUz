const { Patient, sequelize } = require('../models');
const { validateImportRow } = require('../validations/patientValidation');
const { generateBulkPatientId } = require('../utils/patientId');

// Same convention as appointments: only the last 9 digits identify a phone number.
const phoneDigits = (phone) => String(phone || '').replace(/\D/g, '').slice(-9);
const nameKey = (name, birthdate) => `${name.toLowerCase().replace(/\s+/g, ' ').trim()}|${birthdate || ''}`;
// A local number has 9 digits, a full Uzbek one 12; anything else is a typo or two numbers in one cell.
const validPhoneLength = (phone) => [9, 12].includes(String(phone).replace(/\D/g, '').length);

/** Splits submitted rows into rows to create, skipped duplicates and invalid rows. Writes nothing. */
async function planImport(clinicId, rows, transaction) {
  const existing = await Patient.findAll({
    where: { clinicId },
    attributes: ['name', 'phone', 'birthdate'],
    raw: true,
    transaction,
  });
  const knownPhones = new Set(existing.map((p) => phoneDigits(p.phone)).filter(Boolean));
  const knownNames = new Set(existing.map((p) => nameKey(p.name, p.birthdate)));

  const toCreate = [];
  const skipped = [];
  const errors = [];

  rows.forEach((raw, index) => {
    const row = index + 1;
    const { error, value } = validateImportRow(raw);
    if (error) {
      errors.push({ row, message: error.details[0].message });
      return;
    }

    const patient = {
      name: value.name,
      phone: value.phone || null,
      birthdate: value.birthdate ? value.birthdate.slice(0, 10) : null,
      allergies: value.allergies || null,
      notes: value.notes || null,
    };

    if (patient.phone && !validPhoneLength(patient.phone)) {
      errors.push({ row, message: "Telefon raqami noto'g'ri" });
      return;
    }

    const digits = phoneDigits(patient.phone);
    if (digits) {
      if (knownPhones.has(digits)) {
        skipped.push({ row, reason: 'phone' });
        return;
      }
      knownPhones.add(digits);
    } else {
      const key = nameKey(patient.name, patient.birthdate);
      if (knownNames.has(key)) {
        skipped.push({ row, reason: 'name' });
        return;
      }
      knownNames.add(key);
    }
    toCreate.push(patient);
  });

  return { toCreate, skipped, errors };
}

/** Random ids, regenerated until none is used by any patient (soft-deleted ones keep their id). */
async function allocateIds(count, transaction) {
  const ids = new Set();
  while (ids.size < count) {
    while (ids.size < count) ids.add(generateBulkPatientId());
    const taken = await Patient.findAll({
      where: { id: [...ids] },
      attributes: ['id'],
      paranoid: false,
      raw: true,
      transaction,
    });
    taken.forEach(({ id }) => ids.delete(id));
  }
  return [...ids];
}

/** Imports rows into one clinic in a single transaction; with dryRun nothing is written. */
async function importPatients(clinicId, rows, { dryRun = false } = {}) {
  if (dryRun) {
    const { toCreate, skipped, errors } = await planImport(clinicId, rows);
    return { created: toCreate.length, skipped, errors };
  }

  return sequelize.transaction(async (transaction) => {
    // Serializes imports per clinic so two people uploading the same file can't both pass the duplicate check.
    await sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:key))', {
      replacements: { key: `patient-import:${clinicId}` },
      transaction,
    });
    const { toCreate, skipped, errors } = await planImport(clinicId, rows, transaction);
    if (toCreate.length > 0) {
      const ids = await allocateIds(toCreate.length, transaction);
      await Patient.bulkCreate(
        toCreate.map((patient, i) => ({ ...patient, id: ids[i], clinicId })),
        { transaction },
      );
    }
    return { created: toCreate.length, skipped, errors };
  });
}

module.exports = { importPatients };
