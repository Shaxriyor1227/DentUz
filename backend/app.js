// Clinic days and months follow Tashkent time, not the host's UTC.
process.env.TZ = process.env.TZ || 'Asia/Tashkent';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const jwt = require('jsonwebtoken');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

dotenv.config();

const logger = require('./utils/logger');
const { validateEnvironment } = require('./config/validateEnv');
const { assertNoPendingMigrations } = require('./config/migrator');

// Validate mandatory environment variables (fails fast if invalid)
validateEnvironment();

const { setupSwagger } = require('./swagger/swaggerConfig');
const { errorHandler } = require('./middleware/errorHandler');
const { authenticate } = require('./middleware/auth');
const { auditTrail } = require('./middleware/auditTrail');
const db = require('./models');

const authRoutes = require('./routes/authRoutes');
const clinicRoutes = require('./routes/clinicRoutes');
const patientRoutes = require('./routes/patientRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const financeRoutes = require('./routes/financeRoutes');
const odontogramRoutes = require('./routes/odontogramRoutes');
const teamRoutes = require('./routes/teamRoutes');
const userRoutes = require('./routes/userRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const treatmentPlanRoutes = require('./routes/treatmentPlanRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const medicalRecordRoutes = require('./routes/medicalRecordRoutes');
const labOrderRoutes = require('./routes/labOrderRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const superAdminRoutes = require('./routes/superAdminRoutes');
const auditLogRoutes = require('./routes/auditLogRoutes');
const { tenantMiddleware } = require('./middleware/tenantMiddleware');
const { verifyTenantRefs } = require('./middleware/tenantRefs');

const app = express();

// Trust reverse proxy (Render.com, Nginx, Cloudflare) for accurate client IP identification in rate-limiters
app.set('trust proxy', 1);

// Security Headers: Helmet with API-safe policies
app.use(
  helmet({
    contentSecurityPolicy: false, // APIs return JSON; CSP configured on frontend CDN
    crossOriginResourcePolicy: { policy: 'same-origin' },
  })
);
app.use(
  compression({
    level: 6,
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers['x-no-compression']) return false;
      return compression.filter(req, res);
    },
  })
);

// Request ID and Request Logging Middleware
app.use((req, res, next) => {
  const reqId = req.headers['x-request-id'] || crypto.randomUUID();
  req.id = reqId;
  res.setHeader('X-Request-Id', reqId);
  next();
});

// Controllers answer 500 with err.message; keep database details out of production responses.
app.use((req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 500 && body && body.message) {
      logger.error('So\'rov xatosi', { requestId: req.id, method: req.method, url: req.originalUrl, error: body.message });
      if (process.env.NODE_ENV === 'production') {
        return sendJson({ ...body, message: "Ichki server xatosi yuz berdi. Iltimos, keyinroq qayta urinib ko'ring." });
      }
    }
    return sendJson(body);
  };
  next();
});

// Whitelist CORS configuration — Wildcard vercel.app domains removed
const allowedOrigins = (
  process.env.CORS_ORIGINS ||
  process.env.CLIENT_URL ||
  'http://localhost:3000,http://localhost:3001,http://localhost:5173'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser requests (mobile, server-to-server, curl, uptime monitor)
      if (!origin) return callback(null, true);

      // Check exact whitelisted origins
      if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }

      // Allow DentUz Vercel deployments (production and preview branches like dent-uz-pa4p.vercel.app)
      if (/^https:\/\/(dentuz|dent-uz)[a-z0-9-]*\.vercel\.app$/i.test(origin)) {
        return callback(null, true);
      }

      logger.warn(`CORS bloklandi: Ushbu domendan so'rov rad etildi (${origin})`);
      return callback(
        new Error(`CORS bloklandi: Ushbu domendan so'rov qabul qilinmaydi (${origin})`)
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Request-Id'],
  })
);
app.options('*', cors());

// Lowered payload limit to 1MB (file attachments are streamed via multer)
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// NOTE: app.use('/uploads', express.static(...)) removed for medical data protection!
// Files are served securely via GET /api/medical-records/:id/files/:fileId with auth & tenant checks.

// General soft rate-limiter for all /api endpoints: 600 requests per 15 minutes.
// Signed-in staff are counted per account, because a whole clinic usually shares one IP address.
const rateLimitKey = (req) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (token) {
    try {
      const { id } = jwt.verify(token, process.env.JWT_SECRET);
      if (id) return `user:${id}`;
    } catch { /* invalid or expired: counted by IP below */ }
  }
  return ipKeyGenerator(req.ip);
};
const generalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.API_RATE_LIMIT) || 600,
  keyGenerator: rateLimitKey,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: {
    success: false,
    message: "Juda ko'p so'rov yuborildi. Iltimos, keyinroq qayta urinib ko'ring.",
  },
});
// Health / Uptime public endpoint with fast database connectivity check (timeout: 2000ms)
// Placed before generalApiLimiter so external uptime monitors (UptimeRobot) are never blocked
app.get('/api/health', async (req, res) => {
  try {
    const pingPromise = db.sequelize.authenticate();
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Baza ulanishi vaqti tugadi (2s timeout)')), 2000)
    );
    await Promise.race([pingPromise, timeoutPromise]);

    res.status(200).json({
      status: 'ok',
      uptime: Math.floor(process.uptime()),
      database: 'connected',
      timestamp: new Date().toISOString(),
      env: process.env.NODE_ENV || 'development',
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      error: err.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.use('/api', generalApiLimiter);

setupSwagger(app);

app.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'DentUz API',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.head('/', (req, res) => {
  res.status(200).end();
});

// Authentication routes (login, register, refresh are public with rate-limiting; me, logout are authenticated)
app.use('/api/auth', authRoutes);

// Clinic routes (/api/clinics/apply is public for clinic registration; other routes authenticated & tenant-scoped)
app.use('/api', clinicRoutes);

// Protected application modules - ALL require valid JWT authentication & tenant isolation
app.use(
  '/api',
  authenticate,
  tenantMiddleware,
  verifyTenantRefs,
  auditTrail,
  patientRoutes,
  appointmentRoutes,
  financeRoutes,
  odontogramRoutes,
  teamRoutes,
  userRoutes,
  notificationRoutes,
  serviceRoutes,
  treatmentPlanRoutes,
  paymentRoutes,
  medicalRecordRoutes,
  labOrderRoutes,
  inventoryRoutes,
  auditLogRoutes
);

// SuperAdmin module - requires valid JWT authentication + superadmin role
app.use('/api/superadmin', superAdminRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route topilmadi: ${req.method} ${req.originalUrl}`,
  });
});

app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    await db.sequelize.authenticate();
    logger.info('PostgreSQL ulanish muvaffaqiyatli');

    // Verify all database migrations are applied before accepting requests
    await assertNoPendingMigrations();

    // In production, disable sequelize.sync({ alter: true }) to prevent data loss or lockups.
    // In development, sync is allowed.
    if (process.env.NODE_ENV !== 'production') {
      await db.sequelize.sync({ alter: true });
      logger.info('Barcha modellar sinxronlashtirildi (development sync)');
    } else {
      logger.info('Production muhiti: sequelize.sync() o\'chirilgan, migratsiyalar ishlatiladi.');
    }

    const server = app.listen(PORT, () => {
      logger.info(`DentUz API http://localhost:${PORT} portida ishlamoqda`);
      if (process.env.ENABLE_SWAGGER === 'true' || process.env.NODE_ENV !== 'production') {
        logger.info(`Swagger docs: http://localhost:${PORT}/api/docs`);
      }

      // Telegram Bot: Separated from web server. Only starts if explicitly enabled via BOT_ENABLED=true
      if (process.env.BOT_ENABLED === 'true') {
        try {
          const bot = require('./services/telegramBot');
          bot.startPolling();
          require('./services/reminderService').startReminders();
          logger.info('Interactive Telegram Bot ishga tushirildi (BOT_ENABLED=true)');
        } catch (botErr) {
          logger.warn('Bot start error:', { message: botErr.message });
        }
      }
    });

    return server;
  } catch (err) {
    logger.error('Server ishga tushmadi:', err);
    process.exit(1);
  }
};

if (require.main === module) {
  start();
}

const gracefulShutdown = () => {
  try {
    if (process.env.BOT_ENABLED === 'true') {
      const bot = require('./services/telegramBot');
      bot.stopPolling();
      require('./services/reminderService').stopReminders();
    }
  } catch {}
  process.exit(0);
};

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

module.exports = app;
