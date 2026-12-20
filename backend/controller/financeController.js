const crypto = require('crypto');
const { Invoice, Patient, Clinic, Payment, sequelize } = require('../models');
const { validateInvoice } = require('../validations/invoiceValidation');
const { Op } = require('sequelize');
const { getPagination, getPagingData } = require('../utils/pagination');
const { withTenantScope } = require('../utils/tenantScope');
const { paidOf, statusFor, applyToInvoice, sumRevenue } = require('../utils/invoiceBalance');
const { getPeriodRange, getDayRange, getWeekDays, localDate } = require('../utils/period');

const NAME_AND_PHONE = { model: Patient, as: 'patientRecord', attributes: ['id', 'name', 'phone'] };

// Records the rest of an invoice as received, with a payment row when the patient is known.
async function settleInvoice(req, invoice, transaction) {
  const rest = Number(invoice.amount) - paidOf(invoice);
  if (rest <= 0) return;
  if (invoice.patientId) {
    await Payment.create({
      invoiceId: invoice.id,
      patientId: invoice.patientId,
      amount: rest,
      method: invoice.method || 'Naqd',
      receiptNumber: `RCP-${Date.now()}`,
      receivedBy: req.user?.id || null,
      clinicId: invoice.clinicId,
    }, { transaction });
  }
  await applyToInvoice(invoice, rest, transaction);
}

exports.createInvoice = async (req, res) => {
  const { error } = validateInvoice(req.body);
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });

  try {
    const { patientId } = req.body;
    if (patientId) {
      const patient = await Patient.findOne({
        where: withTenantScope(req, { id: patientId }),
      });
      if (!patient) {
        return res.status(404).json({ success: false, message: 'Bemor topilmadi yoki ushbu klinikaga tegishli emas' });
      }
      if (!req.body.patient) {
        req.body.patient = patient.name;
      }
    }

    const { status = 'pending', ...payload } = req.body;
    if (status === 'partial' || status === 'cancelled') {
      return res.status(400).json({ success: false, message: "Yangi hisob-faktura holati 'paid' yoki 'pending' bo'lishi kerak" });
    }
    // The id is global across clinics, so it is always generated here.
    payload.id = `INV-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    payload.clinicId = req.clinicId;
    payload.patientId = payload.patientId || null;

    const invoice = await sequelize.transaction(async (t) => {
      const created = await Invoice.create({ ...payload, status: 'pending' }, { transaction: t });
      if (status === 'paid') await settleInvoice(req, created, t);
      return created;
    });
    res.status(201).json({ success: true, data: invoice });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getInvoices = async (req, res) => {
  try {
    const { status, patientId, search, page, limit, period } = req.query;
    let where = {};
    const { limit: lim, offset } = getPagination(page, limit);

    if (status)    where.status    = status;
    if (patientId) where.patientId = patientId;
    if (period) {
      const [start, end] = getPeriodRange(period);
      where.date = { [Op.gte]: start, [Op.lt]: end };
    }

    if (search && search.trim()) {
      const q = search.trim();
      where[Op.or] = [
        { id:        { [Op.iLike]: `%${q}%` } },
        { patient:   { [Op.iLike]: `%${q}%` } },
        { doctor:    { [Op.iLike]: `%${q}%` } },
        { procedure: { [Op.iLike]: `%${q}%` } },
      ];
    }

    where = withTenantScope(req, where);

    const { count, rows } = await Invoice.findAndCountAll({
      where,
      include: [NAME_AND_PHONE],
      order: [['date', 'DESC'], ['id', 'ASC']],
      limit: lim,
      offset,
    });

    const paging = getPagingData({ count, rows }, page, lim);
    res.status(200).json({
      success: true,
      ...paging,
      data: rows,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getInvoiceById = async (req, res) => {
  try {
    const invoice = await Invoice.findOne({
      where: withTenantScope(req, { id: req.params.id }),
      include: [
        NAME_AND_PHONE,
        { model: Clinic,  as: 'clinic'        },
      ],
    });
    if (!invoice) return res.status(404).json({ success: false, message: 'Hisob-faktura topilmadi' });
    res.status(200).json({ success: true, data: invoice });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateInvoice = async (req, res) => {
  const { error } = validateInvoice(req.body);
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });

  try {
    const invoice = await Invoice.findOne({
      where: withTenantScope(req, { id: req.params.id }),
    });
    if (!invoice) return res.status(404).json({ success: false, message: 'Hisob-faktura topilmadi' });

    const { patientId, patient, doctor, procedure, date, method, amount } = req.body;
    const paid = paidOf(invoice);
    if (Number(amount) < paid) {
      return res.status(409).json({ success: false, message: `Summa qabul qilingan to'lovdan (${paid}) kam bo'lishi mumkin emas` });
    }
    const changes = { patient, doctor, procedure, method, amount, ...(date && { date }), ...(patientId && { patientId }) };
    // Status follows the received money; it is changed through payments or the status endpoint.
    await invoice.update({ ...changes, paidAmount: paid, status: statusFor(Number(amount), paid, invoice.status) });
    res.status(200).json({ success: true, data: invoice });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteInvoice = async (req, res) => {
  try {
    const invoice = await Invoice.findOne({
      where: withTenantScope(req, { id: req.params.id }),
    });
    if (!invoice) return res.status(404).json({ success: false, message: 'Hisob-faktura topilmadi' });

    if (await Payment.count({ where: { invoiceId: invoice.id } })) {
      return res.status(409).json({ success: false, message: "To'lov qabul qilingan hisob-fakturani o'chirib bo'lmaydi. Avval to'lovni o'chiring." });
    }
    const data = invoice.toJSON();
    await invoice.destroy();
    res.status(200).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.searchInvoice = async (req, res) => {
  try {
    const { query } = req.query;
    if (!query) return res.status(400).json({ success: false, message: 'Qidiruv so\'zi kiritilmadi' });

    let where = {
      [Op.or]: [
        { patient:   { [Op.iLike]: `%${query}%` } },
        { doctor:    { [Op.iLike]: `%${query}%` } },
        { procedure: { [Op.iLike]: `%${query}%` } },
      ],
    };
    where = withTenantScope(req, where);

    const invoices = await Invoice.findAll({
      where,
      include: [NAME_AND_PHONE],
      limit: 50,
    });

    res.status(200).json({ success: true, data: invoices });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getStats = async (req, res) => {
  try {
    const { period = 'this_month', weekly } = req.query;
    const range = getPeriodRange(period);
    const open = withTenantScope(req, {
      date: { [Op.gte]: range[0], [Op.lt]: range[1] },
      status: { [Op.in]: ['pending', 'partial'] },
    });

    const [monthlyRevenue, todayRevenue, openAmount, openPaid, pendingCount] = await Promise.all([
      sumRevenue(req.clinicId, range),
      sumRevenue(req.clinicId, getDayRange()),
      Invoice.sum('amount', { where: open }),
      Invoice.sum('paidAmount', { where: open }),
      Invoice.count({ where: open }),
    ]);

    // Revenue for each day of the current week, for the dashboard chart.
    const week = weekly === '1'
      ? await Promise.all(getWeekDays().map(async (day) => ({
        date: localDate(day),
        revenue: await sumRevenue(req.clinicId, getDayRange(day)),
      })))
      : undefined;

    res.status(200).json({
      success: true,
      data: {
        todayRevenue,
        monthlyRevenue,
        pendingPayments: Number(openAmount || 0) - Number(openPaid || 0),
        pendingCount,
        label: period,
        week,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateStatus = async (req, res) => {
  const { status, method } = req.body;
  if (!['paid', 'pending', 'cancelled'].includes(status)) {
    return res.status(400).json({ success: false, message: "Holat 'paid', 'pending' yoki 'cancelled' bo'lishi kerak" });
  }
  if (method && !Invoice.rawAttributes.method.values.includes(method)) {
    return res.status(400).json({ success: false, message: "To'lov usuli noto'g'ri" });
  }

  try {
    const result = await sequelize.transaction(async (t) => {
      const inv = await Invoice.findOne({
        where: withTenantScope(req, { id: req.params.id }),
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      if (!inv) return { code: 404, message: 'Hisob-faktura topilmadi' };

      if (status === 'paid') {
        if (inv.status === 'cancelled') return { code: 409, message: "Bekor qilingan hisob-fakturaga to'lov qabul qilinmaydi" };
        if (method) await inv.update({ method }, { transaction: t });
        await settleInvoice(req, inv, t);
        return { data: inv };
      }
      if (paidOf(inv) > 0) {
        return { code: 409, message: "Bu hisob-faktura bo'yicha to'lov qabul qilingan. Avval to'lovni o'chiring." };
      }
      await inv.update({ status }, { transaction: t });
      return { data: inv };
    });
    if (!result.data) return res.status(result.code).json({ success: false, message: result.message });
    res.status(200).json({ success: true, data: result.data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
