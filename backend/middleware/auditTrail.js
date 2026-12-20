const { logAudit } = require('../utils/auditLogger');

const ACTIONS = { POST: 'CREATE', PUT: 'UPDATE', PATCH: 'UPDATE', DELETE: 'DELETE' };

/**
 * Records who changed what after a successful write. Only the section and the record id are kept,
 * never the submitted data. Password resets write their own, more detailed entry.
 */
function auditTrail(req, res, next) {
  const action = ACTIONS[req.method];
  const [resource, pathId] = req.path.split('/').filter(Boolean);
  if (!action || !resource || resource === 'notifications' || req.path.endsWith('reset-password')) return next();

  let createdId = null;
  const json = res.json.bind(res);
  res.json = (body) => {
    createdId = body?.data?.id || null;
    return json(body);
  };
  res.on('finish', () => {
    if (res.statusCode < 400) logAudit({ req, action, resource, resourceId: pathId || createdId });
  });
  next();
}

module.exports = { auditTrail };
