const Joi = require('joi');

const CATEGORIES = ['consumable', 'implant', 'ortho', 'instrument', 'medication', 'hygiene', 'other'];
// Columns are DECIMAL(10,2).
const MAX_QUANTITY = 99999999.99;

const validateInventory = (data) => {
  const schema = Joi.object({
    name: Joi.string().trim().max(255).required(),
    category: Joi.string().valid(...CATEGORIES).default('consumable'),
    sku: Joi.string().trim().max(255).allow('', null),
    quantity: Joi.number().min(0).max(MAX_QUANTITY).default(0),
    unit: Joi.string().trim().max(32).default('dona'),
    minQuantity: Joi.number().min(0).max(MAX_QUANTITY).default(5),
    costPrice: Joi.number().integer().min(0).default(0),
    supplier: Joi.string().trim().max(255).allow('', null),
    expiryDate: Joi.string().isoDate().allow('', null),
    batchNumber: Joi.string().trim().max(255).allow('', null),
    clinicId: Joi.string().uuid().allow('', null),
  });
  return schema.validate(data);
};

module.exports = { validateInventory, CATEGORIES, MAX_QUANTITY };
