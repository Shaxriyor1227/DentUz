const { Patient, Appointment, Invoice, Odontogram } = require('../models');
const { validatePatient } = require('../validations/patientValidation');
const { Op, literal } = require('sequelize');
const { getPagination, getPagingData } = require('../utils/pagination');
const { withTenantScope } = require('../utils/tenantScope');
// Accountants look patients up for billing and must not see medical notes.
const BILLING_ATTRIBUTES = ['id', 'name', 'phone', 'status', 'balance', 'clinicId', 'createdAt'];
const isAccountant = (req) => req.user?.role === 'accountant';
const visibleAttributes = (req) => (isAccountant(req) ? BILLING_ATTRIBUTES : undefined);

const { filterSql, countByFilter, withSummary } = require('../utils/patientSummary');
const { notifyPatientCreated } = require('../services/notificationService');
const { generatePatientId } = require('../utils/patientId');
const { importPatients } = require('../services/patientImportService');

exports.createPatient = async (req, res) => {
  const { error } = validatePatient(req.body);
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });

  try {
    const payload = { ...req.body };
    if (!payload.id) {
      payload.id = generatePatientId();
    }
    payload.clinicId = req.clinicId;

    const patient = await Patient.create(payload);

    // Asynchronously create system notification
    notifyPatientCreated(patient, req.clinicId).catch(() => {});

    res.status(201).json({ success: true, data: patient });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getPatients = async (req, res) => {
  try {
    const { search, status, filter, page, limit } = req.query;
    const activeFilter = filter || status;
    let where = {};
    const { limit: lim, offset } = getPagination(page, limit);

    const condition = filterSql(activeFilter, '"Patient"');
    if (condition) where[Op.and] = [literal(condition)];

    if (search && search.trim()) {
      const q = search.trim();
      where[Op.or] = [
        { name: { [Op.iLike]: `%${q}%` } },
        { phone: { [Op.iLike]: `%${q}%` } },
        { id: { [Op.iLike]: `%${q}%` } },
        { lastProcedure: { [Op.iLike]: `%${q}%` } },
      ];
    }

    where = withTenantScope(req, where);

    const counts = await countByFilter(req.clinicId);

    const { count, rows } = await Patient.findAndCountAll({
      where,
      attributes: visibleAttributes(req),
      distinct: true,
      order: [['createdAt', 'DESC'], ['id', 'ASC']],
      limit: lim,
      offset,
    });

    const data = await withSummary(rows, { billingOnly: isAccountant(req) });
    const paging = getPagingData({ count, rows: data }, page, lim);
    res.status(200).json({
      success: true,
      ...paging,
      counts,
      allTotalCount: counts.all,
      data,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getPatientById = async (req, res) => {
  try {
    const rawId = req.params.id;
    const possibleIds = [rawId, rawId.startsWith('P-') ? rawId.slice(2) : `P-${rawId}`];

    const where = withTenantScope(req, {
      id: { [Op.in]: possibleIds },
    });

    const patient = await Patient.findOne({
      where,
      include: [
        { model: Appointment, as: 'appointments' },
        { model: Invoice, as: 'invoices' },
        // Reception and nurses do not see the clinical chart (same rule as /odontogram).
        ...(['owner', 'doctor', 'administrator'].includes(req.user?.role) ? [{ model: Odontogram, as: 'odontogram' }] : []),
      ],
    });
    if (!patient) return res.status(404).json({ success: false, message: 'Bemor topilmadi' });
    const [data] = await withSummary([patient]);
    res.status(200).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updatePatient = async (req, res) => {
  const { error } = validatePatient(req.body);
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });

  try {
    const rawId = req.params.id;
    const possibleIds = [rawId, rawId.startsWith('P-') ? rawId.slice(2) : `P-${rawId}`];

    const patient = await Patient.findOne({
      where: withTenantScope(req, { id: { [Op.in]: possibleIds } }),
    });
    if (!patient) return res.status(404).json({ success: false, message: 'Bemor topilmadi' });

    delete req.body.clinicId;
    // A new phone may belong to someone else, so reminders stop until the patient links Telegram again.
    const digits = (phone) => String(phone || '').replace(/\D/g, '').slice(-9);
    if (req.body.phone !== undefined && digits(req.body.phone) !== digits(patient.phone)) {
      Object.assign(req.body, { telegramChatId: null, telegramLinkedAt: null });
    }
    await patient.update(req.body);
    res.status(200).json({ success: true, data: patient });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deletePatient = async (req, res) => {
  try {
    const rawId = req.params.id;
    const possibleIds = [rawId, rawId.startsWith('P-') ? rawId.slice(2) : `P-${rawId}`];

    const patient = await Patient.findOne({
      where: withTenantScope(req, { id: { [Op.in]: possibleIds } }),
    });
    if (!patient) return res.status(404).json({ success: false, message: 'Bemor topilmadi' });

    const data = patient.toJSON();
    await patient.destroy();
    res.status(200).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.searchPatient = async (req, res) => {
  try {
    const { query } = req.query;
    if (!query) return res.status(400).json({ success: false, message: 'Qidiruv so\'zi kiritilmadi' });

    let where = {
      [Op.or]: [
        { name: { [Op.iLike]: `%${query}%` } },
        { phone: { [Op.iLike]: `%${query}%` } },
        { id: { [Op.iLike]: `%${query}%` } },
      ],
    };
    where = withTenantScope(req, where);

    const patients = await Patient.findAll({
      where,
      attributes: visibleAttributes(req),
      limit: 50,
    });

    res.status(200).json({ success: true, data: patients });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.importPatients = async (req, res) => {
  if (!req.clinicId) return res.status(400).json({ success: false, message: 'Klinika tanlanmagan' });
  try {
    const result = await importPatients(req.clinicId, req.body.rows, { dryRun: req.body.dryRun === true });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
