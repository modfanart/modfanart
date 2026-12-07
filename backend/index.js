// index.js

const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const attachDb = require('./src/common/middleware/attachDb');
const requestLogger = require('./src/common/middleware/requestLogger');
const errorHandler = require('./src/common/middleware/error');

dotenv.config();
/** */
const app = express();
app.set('trust proxy', 1);

// ====================== GLOBAL ERROR HANDLERS ======================
process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception:', err.message);
  console.error(err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled Rejection at:', promise);
  console.error('Reason:', reason);
  console.error(reason?.stack || reason);
});

// Keep process alive even if async tasks finish
const keepAlive = setInterval(() => {}, 60 * 60 * 1000); // 1 hour

const TEMP_DIR = process.env.TEMP_UPLOAD_DIR || '/tmp/cdn_uploads';
// ====================== RATE LIMITER ======================
// 100 req / 15 min per IP was far too low for a SPA that fires several
// queries per page plus a 30s notification poll; normal browsing hit 429s,
// which the UI showed as "Failed to load contests" / "@user not found"
// (ART-02, AUTH-08, FAN-01 intermittency). Auth gets its own tighter limit.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX) || 1500,
  message: {
    status: 429,
    message: 'Too many requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ====================== CORS ======================
// Registered before the rate limiter so CORS headers are always present,
// even on a 429 response — otherwise the browser reports a rate-limited
// request as a CORS failure instead of showing the real status.
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  'https://www.modfanofficial.com',
  'https://modfanofficial.com',
  'https://workspace.modfanofficial.com',
  'http://nzncosjnx8014zyshs22q40y.2.25.128.115.sslip.io',
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(null, false); // 👈 IMPORTANT CHANGE
    },
    credentials: true,
  })
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 429,
    message: 'Too many auth attempts, please try again later.',
  },
});

app.use(limiter);
app.use('/api/auth', authLimiter);

// Basic security headers (TECH-02, API side). No extra dependency needed.
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ====================== MIDDLEWARE ======================
// Stripe signature verification needs the *raw* request body. The webhook
// router used to apply express.raw itself, but by then the global
// express.json() below had already consumed and parsed the body, so
// constructEvent always failed. Register the raw parser for that one path
// first; express.json() skips requests whose body has already been read.
app.use('/api/payout/stripe', express.raw({ type: 'application/json' }));
app.use(express.json());
app.use(requestLogger);
app.use(attachDb);
// Staff/admin accountability: record sensitive state changes (see middleware).
app.use(require('./src/common/middleware/audit-trail').auditTrail);

// ====================== STATIC ======================
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}
// ====================== HEALTH ======================
app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// ====================== ROUTES ======================
const routes = [
  // Tag vocabulary (search/autocomplete).
  { path: '/api/tags', module: './src/modules/tags/tag.routes.js' },
  // Artwork<->tag attachment, nested under the artwork it belongs to. This
  // was previously mounted at /api/tags, which produced the unreachable
  // /api/tags/:artworkId/tags and left every tag call 404ing.
  { path: '/api/artwork', module: './src/modules/tags/tagging.routes.js' },
  { path: '/api/contest', module: './src/modules/contests/contest.routes.js' },
  // Unauthenticated, token-keyed reads (the results share link). Everything
  // under /api/contest requires a token; this router must not.
  { path: '/api/public', module: './src/modules/contests/public.routes.js' },
  { path: '/api/order', module: './src/modules/licenses/order.routes.js' },
  {
    path: '/api/category',
    module: './src/modules/artworks/category.routes.js',
  },
  { path: '/api/contact', module: './src/modules/queries/contact.routes.js' },
  { path: '/api/auth', module: './src/modules/auth/auth.routes.js' },
  { path: '/api/roles', module: './src/modules/rbac/role.routes.js' },
  { path: '/api/audit', module: './src/modules/audit/audit.routes.js' },
  { path: '/api/artwork', module: './src/modules/artworks/artwork.routes.js' },
  // Favourites (was never mounted). Plural path matches the frontend client.
  { path: '/api/artworks', module: './src/modules/artworks/favorite.routes.js' },
  { path: '/api/licenses', module: './src/modules/licenses/license.routes.js' },
  { path: '/api/users', module: './src/modules/users/user.routes.js' },
  { path: '/api/brands', module: './src/modules/brands/brand.routes.js' },
  {
    path: '/api/collections',
    module: './src/modules/collections/collection.route.js',
  },
  { path: '/api/search', module: './src/modules/search/search.routes.js' },
  { path: '/api/payout', module: './src/modules/licenses/payout.routes.js' },
  {
    path: '/api/notifications',
    module: './src/modules/notifications/notification.routes.js',
  },
  { path: '/api/tasks', module: './src/modules/tasks/task.routes.js' },
  { path: '/api/projects', module: './src/modules/tasks/project.routes.js' },
  { path: '/api/media', module: './src/modules/cdn/cdn.routes.js' },
  { path: '/api/admin', module: './src/modules/admin/admin.routes.js' },
  { path: '/api/cart', module: './src/modules/cart/cart.routes.js' },

  {
    path: '/api/merch',
    module: './src/modules/merch/merch.routes.js',
  },
  {
    path: '/api/payout',
    module: './src/modules/payout/payout.routes.js',
  },
  {
    path: '/api/review',
    module: './src/modules/review/review.route.js',
  },
  // ── Merch marketplace ──────────────────────────────────────────────
  // Cart-checkout orders: list/detail/pay/confirm/cancel, plus the
  // /:orderId/fulfillments sub-router (shipping + tracking).
  { path: '/api/orders', module: './src/modules/orders/order.routes.js' },
  // Seller onboarding + admin approval.
  {
    path: '/api/seller-profiles',
    module: './src/modules/merch/sellerProfile.routes.js',
  },
  // Marketplace admin: products, sellers, fee rules, print providers, reviews.
  {
    path: '/api/marketplace-admin',
    module: './src/modules/marketplace-admin/marketplaceAdmin.routes.js',
  },
  // Buyer shipping address book.
  { path: '/api/addresses', module: './src/modules/address/address.routes.js' },
];

routes.forEach(({ path, module: mod }) => {
  try {
    app.use(path, require(mod));
    console.log(`✅ Route loaded: ${path}`);
  } catch (err) {
    console.error(`❌ Failed to load ${path}`);
    console.error(err);
  }
});
/** */
// ====================== ERROR HANDLER ======================
app.use(errorHandler);

// ====================== START SERVER ======================
const PORT = 5000;

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Backend running on port ${PORT}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
});

// Release stock held by cart orders that were never paid (every 10 minutes).
const {
  expireStalePendingOrders,
} = require('./src/modules/orders/order.service');

const staleOrderTimer = setInterval(
  async () => {
    try {
      const n = await expireStalePendingOrders(60);
      if (n) console.log(`🧹 Expired ${n} unpaid order(s)`);
    } catch (err) {
      console.error('Stale order sweep failed:', err.message);
    }
  },
  10 * 60 * 1000
);
staleOrderTimer.unref();

// "Notify me" on upcoming contests: contests also open when their start date
// passes, with no edit to hook into, so sweep every 10 minutes.
const { notifyOpenedContests } = require('./src/modules/contests/services/contest-interest.service');
const contestOpenTimer = setInterval(
  async () => {
    try {
      const n = await notifyOpenedContests();
      if (n) console.log(`🔔 Sent ${n} contest-opened notification(s)`);
    } catch (err) {
      console.error('Contest-opened sweep failed:', err.message);
    }
  },
  10 * 60 * 1000
);
contestOpenTimer.unref();

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received, shutting down gracefully');
  server.close(() => process.exit(0));
});
