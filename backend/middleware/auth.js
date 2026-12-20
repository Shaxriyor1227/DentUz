
const jwt = require('jsonwebtoken');
const { User, Clinic } = require('../models');

const BLOCKED_CLINIC_STATUSES = ['suspended', 'cancelled'];
const ACCOUNT_PATHS = ['/api/auth/change-password', '/api/auth/logout', '/api/auth/me'];

// Exact path match: a query string must not be able to open other endpoints.
const isAccountPath = (req) => ACCOUNT_PATHS.includes((req.originalUrl || '').split('?')[0].replace(/\/$/, ''));

/**
 * authenticate — verifies JWT from Authorization header.
 * Attaches `req.user` (without password/refreshToken) on success.
 */
const authenticate = async (req, res, next) => {
  // Routers re-apply this guard; the user is loaded once per request.
  if (req.user) return next();

  try {
    const authHeader = req.headers.authorization || '';

    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Token taqdim etilmagan' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ success: false, message: 'Token taqdim etilmagan' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({ success: false, message: 'Token muddati tugagan' });
      }
      return res.status(401).json({ success: false, message: 'Token noto\'g\'ri' });
    }

    const user = await User.findByPk(decoded.id, {
      include: [{ model: Clinic, as: 'clinic' }],
    });
    if (!user || user.isActive === false) {
      return res.status(401).json({ success: false, message: 'Foydalanuvchi topilmadi yoki hisob faol emas' });
    }

    const clinicStatus = user.clinic?.status;
    if (user.role !== 'superadmin' && BLOCKED_CLINIC_STATUSES.includes(clinicStatus) && !isAccountPath(req)) {
      return res.status(403).json({
        success: false,
        code: 'CLINIC_SUSPENDED',
        message: "Klinika hisobi to'xtatilgan. DentUz bilan bog'laning.",
      });
    }

    req.user = user;

    if (user.mustChangePassword === true) {
      if (!isAccountPath(req)) {
        return res.status(403).json({
          success: false,
          code: 'MUST_CHANGE_PASSWORD',
          message: "Xavfsizlik talabi: Boshqa amallarni bajarishdan oldin parolingizni o'zgartirishingiz shart",
        });
      }
    }

    return next();
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * authorize(...roles) — role-based access control guard.
 * Must be used AFTER authenticate middleware.
 *
 * Usage:  router.get('/admin', authenticate, authorize('owner'), handler)
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Autentifikatsiya talab etiladi' });
    }
    if (req.user.role === 'superadmin') {
      return next();
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Ruxsat yo'q. Talab qilinadigan rol: ${roles.join(' | ')}`,
      });
    }
    next();
  };
};

module.exports = { authenticate, authorize };
