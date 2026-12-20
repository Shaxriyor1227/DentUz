const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');

const paidOf = (invoice) => (
  invoice.status === 'paid' ? Number(invoice.amount || 0) : Number(invoice.paidAmount || 0)
);

/** Status that follows from the two amounts; a cancelled invoice stays cancelled. */
const statusFor = (amount, paid, current) => {
  if (current === 'cancelled') return 'cancelled';
  if (paid >= amount) return 'paid';
  return paid > 0 ? 'partial' : 'pending';
};

/** Adds delta (may be negative) to the paid amount. The invoice row must be locked by the caller. */
async function applyToInvoice(invoice, delta, transaction) {
  const amount = Number(invoice.amount || 0);
  const paid = Math.max(0, paidOf(invoice) + delta);
  await invoice.update({ paidAmount: paid, status: statusFor(amount, paid, invoice.status) }, { transaction });
}

/**
 * Money received in [start, end): payments by their own date, plus the part of an invoice
 * marked as paid that has no payment row (older records), by the invoice date.
 */
async function sumRevenue(clinicId, [start, end]) {
  const clinic = (alias) => (clinicId ? `AND ${alias}."clinicId" = :clinicId` : '');
  const [row] = await sequelize.query(
    `SELECT
       (SELECT COALESCE(SUM(p.amount), 0) FROM payments p
         WHERE p."deletedAt" IS NULL AND p."transactionDate" >= :start AND p."transactionDate" < :end ${clinic('p')})
       +
       (SELECT COALESCE(SUM(GREATEST(
           (CASE WHEN i.status = 'paid' THEN i.amount ELSE i."paidAmount" END)
           - COALESCE((SELECT SUM(x.amount) FROM payments x WHERE x."invoiceId" = i.id AND x."deletedAt" IS NULL), 0), 0)), 0)
         FROM invoices i
         WHERE i."deletedAt" IS NULL AND i.status <> 'cancelled' AND i.date >= :start AND i.date < :end ${clinic('i')})
       AS total`,
    { replacements: { clinicId, start, end }, type: QueryTypes.SELECT }
  );
  return Number(row.total);
}

module.exports = { paidOf, statusFor, applyToInvoice, sumRevenue };
