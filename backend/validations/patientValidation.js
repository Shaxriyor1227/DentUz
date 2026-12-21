const Joi = require('joi');

const validatePatient = (patient) => {
  const schema = Joi.object({
    id: Joi.string().allow('', null),
    name: Joi.string().required(),
    phone: Joi.string().allow('', null),
    birthdate: Joi.string().isoDate().allow('', null),
    age: Joi.number().integer().min(0).max(130).allow(null),
    lastVisit: Joi.string().isoDate().allow('', null),
    lastProcedure: Joi.string().allow('', null),
    nextVisit: Joi.date().allow(null),
    status: Joi.string().valid('today', 'scheduled', 'debtor', 'all'),
    allergies: Joi.string().allow('', null),
    notes: Joi.string().allow('', null),
    balance: Joi.number().allow(null),
    clinicId: Joi.string().uuid().allow('', null),
    telegramChatId: Joi.forbidden(),
    telegramLinkedAt: Joi.forbidden(),
  });

  return schema.validate(patient);
};

const MAX_IMPORT_ROWS = 2000;

// Rows are checked one by one in the controller so a single bad row does not reject the whole file.
const validateImport = (body) => Joi.object({
  rows: Joi.array().items(Joi.object().unknown(true)).min(1).max(MAX_IMPORT_ROWS).required(),
  dryRun: Joi.boolean().strict(),
  clinicId: Joi.any(), // set by the tenant middleware and never read here
}).validate(body);

const importRowSchema = Joi.object({
  name: Joi.string().trim().max(120).required(),
  phone: Joi.string().trim().max(32).allow('', null),
  birthdate: Joi.string().isoDate().allow('', null),
  allergies: Joi.string().trim().max(500).allow('', null),
  notes: Joi.string().trim().max(500).allow('', null),
}).options({ stripUnknown: true });

const validateImportRow = (row) => importRowSchema.validate(row);

module.exports = { validatePatient, validateImport, validateImportRow };
