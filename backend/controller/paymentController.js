const { Payment, Invoice, Patient, User, sequelize } = require('../models');
const { validatePayment } = require('../validations/paymentValidation');
const { Op } = require('sequelize');
const { getPagination, getPagingData } = require('../utils/pagination');
const { withTenantScope } = require('../utils/tenantScope');
const { applyToInvoice, paidOf, sumRevenue } = require('../utils/invoiceBalance');
const { getPeriodRange } = require('../utils/period');
const { notifyPaymentReceived } = require('../services/notificationService');

exports.createPayment = async (req, res) => {
  const { error } = validatePayment(req.body);
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });

  const t = await sequelize.transaction();
  try {
    const { invoiceId, patientId, amount, method, notes, receiptNumber } = req.body;
    const paymentAmount = Number(amount);

    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Noto'g'ri to'lov summasi" });
    }

    // Check that patient belongs to this clinic
    let targetPatient = null;
    if (patientId) {
      targetPatient = await Patient.findOne({
        where: withTenantScope(req, { id: patientId }),
        transaction: t,
      });
      if (!targetPatient) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Bemor topilmadi yoki boshqa klinikaga tegishli' });
      }
    }

    let invoice = null;
    if (invoiceId) {
      // Lock invoice row with transaction.LOCK.UPDATE to prevent race conditions
      invoice = await Invoice.findOne({
        where: withTenantScope(req, { id: invoiceId }),
        lock: t.LOCK.UPDATE,
        transaction: t,
      });

      if (!invoice) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Hisob-faktura topilmadi yoki boshqa klinikaga tegishli' });
      }

      const invoiceTotal = Number(invoice.amount || invoice.total || 0);
      const currentPaid = paidOf(invoice);

      if (invoice.status === 'cancelled') {
        await t.rollback();
        return res.status(409).json({ success: false, message: "Bekor qilingan hisob-fakturaga to'lov qabul qilinmaydi" });
      }
      if (patientId && invoice.patientId && invoice.patientId !== patientId) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Hisob-faktura boshqa bemorga tegishli' });
      }

      // Ortiqcha to'lov (paidAmount > total) rad etilsin
      if (currentPaid + paymentAmount > invoiceTotal) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: `Ortiqcha to'lov rad etildi. To'lanishi kerak bo'lgan qoldiq: ${invoiceTotal - currentPaid}, kiritilgan summa: ${paymentAmount}`,
        });
      }

      await applyToInvoice(invoice, paymentAmount, t);
    }

    const payment = await Payment.create({
      invoiceId: invoiceId || null,
      patientId: patientId || (invoice ? invoice.patientId : null),
      amount: paymentAmount,
      method: method || 'Naqd',
      notes: notes || null,
      receiptNumber: receiptNumber || `RCP-${Date.now()}`,
      receivedBy: req.user?.id || null,
      clinicId: req.clinicId,
    }, { transaction: t });

    await t.commit();

    // Trigger notification asynchronously
    notifyPaymentReceived(payment, targetPatient, req.clinicId).catch(() => {});

    res.status(201).json({ success: true, data: payment });
  } catch (err) {
    await t.rollback();
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getPayments = async (req, res) => {
  try {
    const { patientId, invoiceId, method, search, page, limit } = req.query;
    let where = {};
    const { limit: lim, offset } = getPagination(page, limit);

    if (patientId) where.patientId = patientId;
    if (invoiceId) where.invoiceId = invoiceId;
    if (method)    where.method    = method;

    if (search && search.trim()) {
      const q = search.trim();
      where[Op.or] = [
        { receiptNumber: { [Op.iLike]: `%${q}%` } },
        { notes:         { [Op.iLike]: `%${q}%` } },
      ];
    }

    where = withTenantScope(req, where);

    const { count, rows } = await Payment.findAndCountAll({
      where,
      include: [
        { model: Patient, as: 'patient',  attributes: ['id', 'name', 'phone'] },
        { model: Invoice, as: 'invoice',  attributes: ['id', 'amount', 'status'] },
        { model: User,    as: 'receiver', attributes: ['id', 'name'] },
      ],
      order: [['transactionDate', 'DESC'], ['id', 'ASC']],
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

exports.getPaymentById = async (req, res) => {
  try {
    const payment = await Payment.findOne({
      where: withTenantScope(req, { id: req.params.id }),
      include: [
        { model: Patient, as: 'patient' },
        { model: Invoice, as: 'invoice' },
        { model: User,    as: 'receiver', attributes: ['id', 'name'] },
      ],
    });
    if (!payment) return res.status(404).json({ success: false, message: 'To\'lov topilmadi' });
    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getPaymentStats = async (req, res) => {
  try {
    const { period = 'this_month' } = req.query;
    const totalCollected = await sumRevenue(req.clinicId, getPeriodRange(period));

    res.status(200).json({
      success: true,
      data: { period, totalCollected: totalCollected || 0 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Locks the payment and its invoice so the balance stays correct under parallel requests.
async function lockPayment(req, transaction) {
  const payment = await Payment.findOne({
    where: withTenantScope(req, { id: req.params.id }),
    lock: transaction.LOCK.UPDATE,
    transaction,
  });
  if (!payment) return {};
  const invoice = payment.invoiceId
    ? await Invoice.findOne({
        where: withTenantScope(req, { id: payment.invoiceId }),
        lock: transaction.LOCK.UPDATE,
        transaction,
      })
    : null;
  return { payment, invoice };
}

exports.updatePayment = async (req, res) => {
  const { error } = validatePayment(req.body);
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });

  try {
    const result = await sequelize.transaction(async (t) => {
      const { payment, invoice } = await lockPayment(req, t);
      if (!payment) return { status: 404, message: "To'lov topilmadi" };

      // A payment is not moved to another invoice or patient: delete it and record a new one.
      const { amount, method, notes, receiptNumber, transactionDate } = req.body;
      const delta = Number(amount) - Number(payment.amount);
      if (invoice && delta > Number(invoice.amount) - paidOf(invoice)) {
        return { status: 400, message: "Ortiqcha to'lov rad etildi" };
      }
      await payment.update({
        amount,
        ...(method && { method }),
        ...(notes !== undefined && { notes }),
        ...(receiptNumber && { receiptNumber }),
        ...(transactionDate && { transactionDate }),
      }, { transaction: t });
      if (invoice && delta !== 0) await applyToInvoice(invoice, delta, t);
      return { data: payment };
    });
    if (!result.data) return res.status(result.status).json({ success: false, message: result.message });
    res.status(200).json({ success: true, data: result.data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deletePayment = async (req, res) => {
  try {
    const found = await sequelize.transaction(async (t) => {
      const { payment, invoice } = await lockPayment(req, t);
      if (!payment) return false;
      if (invoice) await applyToInvoice(invoice, -Number(payment.amount), t);
      await payment.destroy({ transaction: t });
      return true;
    });
    if (!found) return res.status(404).json({ success: false, message: "To'lov topilmadi" });
    res.status(200).json({ success: true, message: "To'lov o'chirildi" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
