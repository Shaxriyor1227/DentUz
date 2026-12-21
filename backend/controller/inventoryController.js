const { Inventory, sequelize } = require('../models');
const { Op, where: sqlWhere, col } = require('sequelize');
const { getPagination, getPagingData } = require('../utils/pagination');
const { withTenantScope } = require('../utils/tenantScope');
const { notifyLowStock } = require('../services/notificationService');
const { CATEGORIES, MAX_QUANTITY } = require('../validations/inventoryValidation');

const MAX_ADJUST = 1000000;

const nameMatch = (query) => {
  const pattern = `%${String(query).trim()}%`;
  return [
    { name:     { [Op.iLike]: pattern } },
    { sku:      { [Op.iLike]: pattern } },
    { supplier: { [Op.iLike]: pattern } },
  ];
};

// An empty date field means "no expiry date"; the column cannot store an empty string.
const withNullDate = (body) => ('expiryDate' in body ? { ...body, expiryDate: body.expiryDate || null } : body);

// Input is validated by the route, so the body can be stored as it is (clinicId is always forced).
exports.createInventory = async (req, res) => {
  try {
    const item = await Inventory.create({ ...withNullDate(req.body), clinicId: req.clinicId });
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getInventories = async (req, res) => {
  try {
    const { category, lowStock, search, page, limit } = req.query;
    const { limit: lim, offset } = getPagination(page, limit);

    if (category && !CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, message: 'Noto\'g\'ri kategoriya' });
    }

    const conditions = [];
    if (category) conditions.push({ category });
    if (search && String(search).trim()) conditions.push({ [Op.or]: nameMatch(search) });
    // Filtered in SQL so that counts and pages stay correct.
    if (lowStock === 'true') conditions.push(sqlWhere(col('quantity'), Op.lte, col('minQuantity')));

    const { count, rows } = await Inventory.findAndCountAll({
      where: withTenantScope(req, conditions.length ? { [Op.and]: conditions } : {}),
      order: [['name', 'ASC']],
      limit: lim,
      offset,
    });

    const paging = getPagingData({ count, rows }, page, lim);
    res.status(200).json({ success: true, ...paging, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getInventoryById = async (req, res) => {
  try {
    const item = await Inventory.findOne({
      where: withTenantScope(req, { id: req.params.id }),
    });
    if (!item) return res.status(404).json({ success: false, message: 'Mahsulot topilmadi' });
    res.status(200).json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateInventory = async (req, res) => {
  try {
    const item = await Inventory.findOne({
      where: withTenantScope(req, { id: req.params.id }),
    });
    if (!item) return res.status(404).json({ success: false, message: 'Mahsulot topilmadi' });

    const changes = { ...req.body };
    delete changes.clinicId;
    // Stock changes go through /adjust (row lock + low-stock alert); a stale form must not overwrite them.
    delete changes.quantity;
    await item.update(withNullDate(changes));
    res.status(200).json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * adjustQuantity: Atomic increment/decrement under transaction with row locking
 * Ensures quantity cannot drop below 0.
 */
exports.adjustQuantity = async (req, res) => {
  const raw = req.body.delta !== undefined ? req.body.delta : req.body.quantity;
  const delta = typeof raw === 'string' && raw.trim() === '' ? NaN : Number(raw);
  if (typeof raw === 'boolean' || raw === null || !Number.isFinite(delta) || Math.abs(delta) < 0.01 || Math.abs(delta) > MAX_ADJUST) {
    return res.status(400).json({ success: false, message: 'Delta 0 dan farqli raqam bo\'lishi shart' });
  }

  const t = await sequelize.transaction();
  try {
    const item = await Inventory.findOne({
      where: withTenantScope(req, { id: req.params.id }),
      lock: t.LOCK.UPDATE,
      transaction: t,
    });

    if (!item) {
      await t.rollback();
      return res.status(404).json({ success: false, message: 'Mahsulot topilmadi' });
    }

    const previousQty = Number(item.quantity || 0);
    if (previousQty + delta < 0) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `Ombor qoldig'i yetarli emas. Hozirgi qoldiq: ${previousQty}, o'zgarish: ${delta}`,
      });
    }
    if (previousQty + delta > MAX_QUANTITY) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Qoldiq ruxsat etilgan chegaradan oshib ketadi' });
    }

    // Atomic increment/decrement
    await item.increment('quantity', { by: delta, transaction: t });
    await item.reload({ transaction: t });

    await t.commit();

    // Only the adjustment that crosses the minimum raises the alert, not every later one.
    const minimum = Number(item.minQuantity);
    if (delta < 0 && previousQty > minimum && Number(item.quantity) <= minimum) {
      notifyLowStock(item, req.clinicId).catch(() => {});
    }

    res.status(200).json({ success: true, data: item });
  } catch (err) {
    if (!t.finished) await t.rollback();
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.searchInventory = async (req, res) => {
  try {
    const { query } = req.query;
    if (!query || !String(query).trim()) {
      return res.status(400).json({ success: false, message: 'Qidiruv so\'zi kiritilmadi' });
    }

    const items = await Inventory.findAll({
      where: withTenantScope(req, { [Op.or]: nameMatch(query) }),
      order: [['name', 'ASC']],
      limit: 50,
    });

    res.status(200).json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteInventory = async (req, res) => {
  try {
    const item = await Inventory.findOne({
      where: withTenantScope(req, { id: req.params.id }),
    });
    if (!item) return res.status(404).json({ success: false, message: 'Mahsulot topilmadi' });

    const data = item.toJSON();
    await item.destroy();
    res.status(200).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
