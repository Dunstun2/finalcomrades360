console.error('🚀 SERVER STARTING - VERSION: ' + Date.now());
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

// Load environment variables
dotenv.config();

// DETECT STATIC PATHS GLOBALLY
const IS_PROD = process.env.NODE_ENV === 'production';
const rootStaticPath = path.resolve(__dirname, 'public');
const cpanelPath = path.resolve(__dirname, '../public_html');
const productionPath = path.join(__dirname, 'public');
const developmentPath = path.join(__dirname, '../frontend/dist');

// PRODUCTION PRIORITY: In cPanel/Passenger, the backend is often in a peer folder to public_html
let GLOBAL_STATIC_PATH = developmentPath;
if (IS_PROD) {
  if (fs.existsSync(cpanelPath)) {
    GLOBAL_STATIC_PATH = cpanelPath;
  } else if (fs.existsSync(productionPath)) {
    GLOBAL_STATIC_PATH = productionPath;
  } else if (fs.existsSync(rootStaticPath)) {
    GLOBAL_STATIC_PATH = rootStaticPath;
  } else if (fs.existsSync(path.resolve(__dirname, '../../public_html'))) {
    // Extra fallback for deep structures
    GLOBAL_STATIC_PATH = path.resolve(__dirname, '../../public_html');
  }
}
console.log(`[server] Static System Initialized: ${GLOBAL_STATIC_PATH} (Mode: ${process.env.NODE_ENV || 'development'})`);
if (!fs.existsSync(GLOBAL_STATIC_PATH)) {
  console.error(`⚠️ WARNING: GLOBAL_STATIC_PATH does not exist: ${GLOBAL_STATIC_PATH}`);
}
if (!fs.existsSync(path.join(GLOBAL_STATIC_PATH, 'index.html'))) {
  console.error(`⚠️ WARNING: index.html not found in static path: ${GLOBAL_STATIC_PATH}`);
}

// WhatsApp service will be initialized after server start
let messageService;

// Initialize Express app with timeout configuration
const app = express();

// Absolute first configuration: Trust proxy (for cPanel/Passenger/Cloudflare)
app.set('trust proxy', true);
console.log('[Init] Express Trust Proxy set to:', app.get('trust proxy'));

// Set server timeout to 60 seconds (60000ms)
app.set('timeout', 60000);

// Security Middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: { policy: "unsafe-none" },
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(compression());

// Rate Limiting — protect against brute-force and abuse
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Increased from 300 to 1000 requests per 15min per IP (modern SPAs make many parallel requests)
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
  validate: { trustProxy: false }, // Acknowledge proxy trust to stop validation warnings
  // Skip rate limiting for config endpoints that are safe and needed for app initialization
  skip: (req) => {
    const configEndpoints = [
      '/api/platform/config/',
      '/api/categories',
      '/api/auth/me'
    ];
    return configEndpoints.some(endpoint => req.path.startsWith(endpoint));
  }
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 login/register attempts per 15min per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again in 15 minutes.' },
  validate: { trustProxy: false } // Acknowledge proxy trust to stop validation warnings
});
// DIAGNOSTIC LOGGING: Dev only — remove console.error spam from production
if (process.env.NODE_ENV !== 'production') {
  app.use('/api', (req, res, next) => {
    console.error(`[ROUTE-DIAGNOSTIC] ${req.method} ${req.url} (Path: ${req.path})`);
    next();
  });
}

app.use('/api', globalLimiter); // Apply global rate limit to all API routes
app.use('/api/auth/login', authLimiter); // Stricter limit on login
app.use('/api/auth/register', authLimiter); // Stricter limit on register

const IS_DEV = process.env.NODE_ENV !== 'production';

// Dynamically build allowed origins
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'https://comrades360.co.ke',
  'https://www.comrades360.co.ke',
  'https://comrades360.shop',
  'https://www.comrades360.shop',
  ...(IS_DEV ? [
    'http://localhost:4000',
    'http://127.0.0.1:4000',
    'http://localhost:4500',
    'http://127.0.0.1:4500',
    'http://localhost:3000',
    'http://127.0.0.1:3000'
  ] : [])
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps/curl)
    if (!origin) return callback(null, true);

    const isAllowed = allowedOrigins.some(o => origin === o || origin.startsWith(o));
    if (isAllowed) {
      callback(null, true);
    } else {
      if (IS_DEV) console.warn(`[CORS] Blocked: ${origin}`);
      callback(new Error(`CORS policy blockage`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-password', 'X-Admin-Password', 'X-Access-Token', 'x-access-token']
}));

// Apply JSON body parsing middleware globally
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Global Request Logger (Dev Only)
if (process.env.NODE_ENV === 'development') {
  app.use((req, res, next) => {
    console.log(`[server] ${req.method} ${req.url}`);
    next();
  });
}

// Global real-time sync emitter for successful write operations
const { realtimeSyncMiddleware } = require('./middleware/realtimeSync');
app.use(realtimeSyncMiddleware);

// Import routes
// Route Initialization Function (Lazy Loaded)
let routesInitialized = false;
app.use('/api', (req, res, next) => {
  if (!routesInitialized) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    res.set('Retry-After', '2');
    return res.status(503).json({
      success: false,
      message: 'Server is starting up, please retry in a moment.'
    });
  }
  next();
});

function initializeRoutes(app) {
  console.error('ℹ️ Registering core API routes...');

  // Wrap each require to identify which file fails with "Unexpected token 'const'"
  const safeRequire = (path, name) => {
    try {
      console.error(`  → Loading ${name}...`);
      const module = require(path);
      console.error(`  ✅ ${name}`);
      return module;
    } catch (err) {
      console.error(`  ❌ ${name} FAILED`);
      console.error(`     Path: ${path}`);
      console.error(`     Error: ${err.message}`);
      console.error(`     Stack: ${err.stack.split('\n').slice(0, 5).join('\n')}`);
      throw err;
    }
  };

  app.use('/api/auth', safeRequire('./modules/auth/routes', 'auth'));
  app.use('/api/password-reset', safeRequire('./modules/auth/routes/passwordReset.routes', 'password-reset'));
  app.use('/api/2fa', safeRequire('./modules/auth/routes/twoFactorAuth.routes', '2fa'));
  app.use('/api/users', safeRequire('./modules/users/routes', 'users'));
  app.use('/api/categories', safeRequire('./modules/platform/routes/category.routes', 'categories'));
  app.use('/api/cart', safeRequire('./modules/orders/routes/cart.routes', 'cart'));
  app.use('/api/wishlist', safeRequire('./modules/orders/routes/wishlist.routes', 'wishlist'));
  app.use('/api/ultra-fast', safeRequire('./modules/platform/routes/ultraFast.routes', 'ultra-fast'));

  console.error('ℹ️ Registering extended API modules...');
  app.use('/api/platform', require('./modules/platform/routes'));
  app.use('/api/products', require('./modules/products/routes'));
  app.use('/api/role-management', require('./modules/users/routes/roles.routes'));
  app.use('/api/admin/categories', require('./modules/admin/routes/category.routes'));
  app.use('/api/orders', require('./modules/orders/routes'));
  app.use('/api/returns', require('./modules/orders/routes/return.routes'));
  app.use('/api/subscriptions', require('./modules/subscriptions/routes'));
  app.use('/api/notifications', require('./modules/platform/routes/notification.routes'));
  try {
    const quickActionRoutes = require('./modules/platform/routes/quickAction.routes');
    app.use('/api/quick-action', quickActionRoutes);
    console.error('✅ /api/quick-action routes loaded successfully');
  } catch (err) {
    console.error('❌ CRITICAL: Failed to load /api/quick-action routes:', err.message);
  }
  try {
    const loyaltyRoutes = require('./modules/loyalty/routes/index');
    const { adminRouter } = require('./modules/loyalty/routes/index');
    app.use('/api/loyalty', loyaltyRoutes);
    app.use('/api/admin/loyalty', adminRouter);
    console.error('✅ /api/loyalty and /api/admin/loyalty routes loaded successfully');
  } catch (err) {
    console.error('❌ CRITICAL: Failed to load loyalty routes:', err.message);
  }
  app.use('/api/upload', require('./modules/platform/routes/upload.routes'));
  app.use('/api/admin/users', require('./modules/admin/routes/userManagement.routes'));
  app.use('/api/role-applications', require('./modules/users/routes/roleApplications.routes'));
  app.use('/api/admin', require('./modules/sellers/routes/sellerManagement.routes'));
  app.use('/api/admin', require('./modules/admin/routes'));
  app.use('/api/admin-tools', require('./modules/admin/routes/tools.routes'));
  app.use('/api/admin/marketing', require('./modules/admin/routes/marketing.routes'));
  app.use('/api/superadmin', require('./modules/admin/routes/security.routes'));
  app.use('/api/services', require('./modules/services/routes'));
  app.use('/api/profile', require('./modules/users/routes/profile.routes'));
  app.use('/api/social-media', require('./modules/marketing/routes/socialMedia.routes'));
  app.use('/api/social-media-accounts', require('./modules/marketing/routes/socialMedia.routes'));
  app.use('/api/contact', require('./modules/platform/routes/contact.routes'));
  app.use('/api/product-inquiries', require('./modules/products/routes/inquiry.routes'));
  app.use('/api/cms', require('./routes/cmsRoutes'));

  // SUPPORT BOTH HYPHENATED AND NON-HYPHENATED FASTFOOD PATHS
  const fastFoodRoutes = require('./modules/fastfood/routes');
  app.use('/api/fast-food', fastFoodRoutes);
  app.use('/api/fastfood', fastFoodRoutes);

  app.use('/api/marketing', require('./modules/marketing/routes'));
  app.use('/api/hero-promotions', require('./modules/marketing/routes/heroPromotion.routes'));
  app.use('/api/image', require('./modules/platform/routes/image.routes'));
  app.use('/api/job-openings', require('./modules/platform/routes/jobOpening.routes'));
  app.use('/api/seller', require('./modules/users/routes/seller.routes'));
  app.use('/api/cache', require('./modules/platform/routes/cache.routes'));
  app.use('/api/search', require('./modules/platform/routes/search.routes'));
  app.use('/api/verification', require('./modules/platform/routes/verification.routes'));
  app.use('/api/wallet', require('./modules/finance/routes/wallet.routes'));

  app.use('/api/delivery', require('./modules/delivery/routes'));
  app.use('/api/warehouse', require('./modules/delivery/routes/warehouse.routes'));
  app.use('/api/pickup-station', require('./modules/delivery/routes/pickupStation.routes'));
  app.use('/api/station-manager', require('./modules/delivery/routes/stationManager.routes'));

  // Final heavy route modules
  app.use('/api/finance', require('./modules/finance/routes'));
  app.use('/api/commissions', require('./modules/finance/routes/commission.routes'));
  app.use('/api/promo-codes', require('./modules/finance/routes/promoCode.routes'));
  app.use('/api/vouchers', require('./modules/vouchers/routes'));
  app.use('/api/payments', require('./modules/finance/routes/payment.routes'));
  app.use('/api/payment-methods', require('./modules/finance/routes/paymentMethod.routes'));
  app.use('/api/analytics', require('./modules/platform/routes/analytics.routes'));
  app.use('/api/inventory', require('./modules/platform/routes/inventory.routes'));
  app.use('/api/payment-enhancements', require('./modules/finance/routes/paymentEnhancements.routes'));
  app.use('/api/handover', require('./modules/delivery/routes/handover.routes'));
  app.use('/api/support', require('./modules/platform/routes/support.routes'));
  app.use('/api/batches', require('./modules/platform/routes/batch.routes'));
  app.use('/api/images', require('./modules/platform/routes/image.routes'));

  // Sitemap and SEO-friendly routes
  app.use('/', require('./routes/sitemapRoutes'));

  console.error('✅ 35+ Route modules successfully lazy-loaded.');

  // FINALIZE: Mount catch-all and 404 handlers AFTER all routes are ready
  finalizeMiddleware(app);
  routesInitialized = true;
}

// Final Middleware Function (Deferred to stay at end of stack)
function finalizeMiddleware(app) {
  console.error('ℹ️ Finalizing middleware stack (Catch-all & 404)...');

  // Health check endpoint (moved here for consistency)
  app.get('/api/health', (req, res) => {
    res.status(200).json({
      status: 'OK',
      message: 'Server is fully initialized'
    });
  });

  // SPA catch-all
  app.get('*', (req, res, next) => {
    // 1. Instantly skip API and Uploads
    if (req.url.startsWith('/api') || req.url.startsWith('/uploads')) {
      return next();
    }

    // 2. Identify file extension
    const ext = path.extname(req.path);

    // 3. For navigation requests (no extension) or index.html, serve the entry point
    if (!ext || ext === '.html') {
      const indexPath = path.join(GLOBAL_STATIC_PATH, 'index.html');
      if (fs.existsSync(indexPath)) {
        return res.sendFile(indexPath);
      } else {
        console.error(`[SPA-ERROR] index.html missing at ${indexPath} for request ${req.url}`);
        // If index.html is missing but it's a page request, don't fall through to 404 JSON yet
        // maybe provide a simple fallback or let it next()
      }
    }

    next();
  });

  // Global 404 handler
  app.use('*', (req, res) => {
    res.status(404).json({
      message: 'Route not found',
      path: req.originalUrl,
      help: 'This route was not found among the 35+ lazy-loaded modules.'
    });
  });

  console.error('✨ Server Middleware Finalized.');
}
// Initialize database connection
const { testConnection } = require('./database/database');

// Global Maintenance Mode Middleware with in-memory caching
let cachedMaintenanceSettings = null;
let lastMaintenanceCheck = 0;

app.use(async (req, res, next) => {
  // EMERGENCY TOTAL BYPASS
  return next();

  // Always allow critical/admin/auth paths (INSTANT BYPASS)
  const path = req.path.toLowerCase();
  const allowList = [
    '/api/auth/login',
    '/api/auth/me',
    '/api/admin',
    '/api/config',
    '/api/platform',
    '/api/users/me',
    '/api/profile/dashboard-password'
  ];

  if (allowList.some(p => path.startsWith(p.toLowerCase()))) return next();

  try {
    // Refresh cache every 60 seconds
    const now = Date.now();
    if (!cachedMaintenanceSettings || (now - lastMaintenanceCheck > 60000)) {
      const { PlatformConfig } = require('./models');
      const config = await PlatformConfig.findOne({ where: { key: 'maintenance_settings' } });
      if (config) {
        cachedMaintenanceSettings = typeof config.value === 'string' ? JSON.parse(config.value) : config.value;
      } else {
        cachedMaintenanceSettings = { enabled: false };
      }
      lastMaintenanceCheck = now;
    }

    const settings = cachedMaintenanceSettings;
    if (!settings) return next();

    /* TEMPORARY EMERGENGY BYPASS: Maintenance Mode is forced to OFF
    if (settings.enabled) {
      console.error(`[MAINTENANCE] Blocking request to: ${req.path}`);
      return res.status(503).json({ 
        success: false, 
        maintenance: true,
        message: settings.message || 'System is currently under maintenance. Please try again later.' 
      });
    }
    */

    // 2. GRANULAR Check (for non-admins)
    if (settings.dashboards || settings.sections) {
      const path = req.path;
      let block = null;

      // Dashboard Mapping
      if (path.startsWith('/api/admin')) block = settings.dashboards?.admin;
      else if (path.startsWith('/api/seller')) block = settings.dashboards?.seller;
      else if (path.startsWith('/api/marketing')) block = settings.dashboards?.marketer;
      else if (path.startsWith('/api/delivery')) block = settings.dashboards?.delivery;
      else if (path.startsWith('/api/station') || path.startsWith('/api/pickup-station') || path.startsWith('/api/warehouse')) block = settings.dashboards?.station;
      else if (path.startsWith('/api/ops')) block = settings.dashboards?.ops;
      else if (path.startsWith('/api/logistics')) block = settings.dashboards?.logistics;
      else if (path.startsWith('/api/finance')) block = settings.dashboards?.finance;
      else if (path.startsWith('/api/service-provider')) block = settings.dashboards?.provider;

      // Public Section Mapping — handle both hyphenated and non-hyphenated formats
      else if (path.startsWith('/api/products')) block = settings.sections?.products;
      else if (path.startsWith('/api/services')) block = settings.sections?.services;
      else if (path.startsWith('/api/fast-food') || path.startsWith('/api/fastfood')) block = settings.sections?.fastfood;

      if (block?.enabled) {
        // If it's a public section, return 404 to hide it "silently"
        const isSection = path.startsWith('/api/products') || path.startsWith('/api/services') || path.startsWith('/api/fast-food') || path.startsWith('/api/fastfood');

        if (isSection) {
          return res.status(404).json({
            success: false,
            message: 'Section not available'
          });
        }

        // Dashboards still return 503 for the proper redirect
        return res.status(503).json({
          success: false,
          maintenance: true,
          granular: true,
          message: block.message || 'This section is currently under maintenance.'
        });
      }
    }
  } catch (err) {
    // Fail silent to allow app startup
    console.warn('[server] Maintenance check failed:', err.message);
  }
  next();
});


// Serve static files from uploads directory with aggressive caching and subdirectory fallback
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const CPANEL_UPLOADS_DIR = path.join(__dirname, '../public_html/uploads');
const UPLOAD_SUB_DIRS = ['', 'products', 'other', 'services', 'profiles', 'ids', 'fastfood', 'banners'];

const placeholderSvg = `<svg width="400" height="400" viewBox="0 0 400 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="400" fill="#f3f4f6"/>
  <text x="200" y="200" font-family="sans-serif" font-size="18" text-anchor="middle" dominant-baseline="middle" fill="#9ca3af">No Image</text>
</svg>`;

app.use('/uploads', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.header('Access-Control-Max-Age', '86400');

  // Cache images
  if (req.method === 'GET' && !req.url.includes('?')) {
    res.header('Cache-Control', 'public, max-age=31536000, immutable');
  } else {
    res.header('Cache-Control', 'public, max-age=3600');
  }

  // Extract clean requested file path (remove leading slash and query params)
  const cleanPath = req.path.replace(/^\/+/, '');
  if (!cleanPath) return next();

  // 1. Direct path check in backend/uploads
  const directPath = path.join(UPLOADS_DIR, cleanPath);
  if (fs.existsSync(directPath) && fs.statSync(directPath).isFile()) {
    return res.sendFile(directPath);
  }

  // 2. Direct path check in public_html/uploads
  const cpanelDirectPath = path.join(CPANEL_UPLOADS_DIR, cleanPath);
  if (fs.existsSync(cpanelDirectPath) && fs.statSync(cpanelDirectPath).isFile()) {
    return res.sendFile(cpanelDirectPath);
  }

  // 3. If cleanPath is just a filename, search known subdirectories
  const baseFileName = path.basename(cleanPath);
  for (const subDir of UPLOAD_SUB_DIRS) {
    if (!subDir) continue;
    const candidatePath = path.join(UPLOADS_DIR, subDir, baseFileName);
    if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
      return res.sendFile(candidatePath);
    }
    const cpanelCandidatePath = path.join(CPANEL_UPLOADS_DIR, subDir, baseFileName);
    if (fs.existsSync(cpanelCandidatePath) && fs.statSync(cpanelCandidatePath).isFile()) {
      return res.sendFile(cpanelCandidatePath);
    }
  }

  // 4. If image extension and not found on disk, serve clean SVG placeholder instead of broken JSON 404
  const ext = path.extname(baseFileName).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif', '.heic', '.heif', ''].includes(ext)) {
    res.set('Content-Type', 'image/svg+xml');
    return res.send(placeholderSvg);
  }

  res.status(404).json({ message: 'Resource not found' });
});

app.use(express.static(GLOBAL_STATIC_PATH));

// SPA Fallback - Always serve index.html for non-API routes.
// Maintenance enforcement happens at two levels:
//   1. API middleware (above) — blocks /api/* calls with 503 for non-admins
//   2. React frontend — interceptors and startup check redirect non-admins to /maintenance
// We do NOT serve a maintenance HTML page here because:
//   a) Browsers never send Authorization headers during page navigation (can't detect admin)
//   b) Serving raw HTML breaks Vite's lazy-loaded module imports

// SPA Fallback - Registered later in finalizeMiddleware



// Initialize SQLite performance tuning
const { sequelize } = require('./database/database'); // Verified

if (sequelize.options.dialect === 'sqlite') {
  sequelize.authenticate().then(() => {
    console.log('🔧 Running SQLite PRAGMA tuning...');
    sequelize.query('PRAGMA journal_mode = WAL;');
    sequelize.query('PRAGMA synchronous = NORMAL;');
    sequelize.query('PRAGMA temp_store = MEMORY;');
    sequelize.query('PRAGMA mmap_size = 30000000000;');
  }).catch(err => console.error('Failed to run PRAGMAs:', err));
}

// Health check endpoint

// Health check endpoint - Registered later in finalizeMiddleware


// Error handling middleware
// Error handling middleware

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const errorDetail = `\n--- ${new Date().toISOString()} ---\n` +
    `Request: ${req.method} ${req.url}\n` +
    `Error: ${err.message}\n` +
    `Stack: ${err.stack}\n` +
    `Body: ${JSON.stringify(req.body || {})}\n`;

  fs.appendFileSync(path.join(__dirname, 'error.log'), errorDetail);
  console.error('Error middleware:', err.stack);

  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && {
      stack: err.stack,
      detail: 'Check backend/error.log for more info'
    })
  });
});


// 404 handler - Registered later in finalizeMiddleware

// Use a dedicated backend dev port so it does not collide with other workspaces.

// Socket.IO setup
const { createServer } = require('http');
const { Server } = require('socket.io');
const { setIO } = require('./realtime/socket');

// Initialize HTTP server and Socket.IO outside to ensure singleton status
const server = createServer(app);
server.timeout = 60000;
server.keepAliveTimeout = 65000;

const DEFAULT_PORT = process.env.BACKEND_PORT || (process.env.NODE_ENV === 'production' ? (process.env.PORT || 5000) : 5002);

// Socket.IO configuration
const socketAllowedOrigins = [
  process.env.FRONTEND_URL,
  'https://comrades360.co.ke',
  'https://www.comrades360.co.ke',
  'https://comrades360.shop',
  'https://www.comrades360.shop',
  ...(process.env.NODE_ENV !== 'production' ? [
    'http://localhost:4000',
    'http://127.0.0.1:4000',
    'http://localhost:4500',
    'http://127.0.0.1:4500',
    'http://localhost:3000',
    'http://127.0.0.1:3000'
  ] : [])
].filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || socketAllowedOrigins.some(o => origin.startsWith(o))) {
        callback(null, true);
      } else {
        console.warn(`[Socket.IO CORS] Blocked: ${origin}`);
        callback(new Error(`Socket.IO CORS: origin '${origin}' is not allowed.`));
      }
    },
    methods: ['GET', 'POST'],
    credentials: true
  },
  transports: ['polling', 'websocket'], // Prioritize WebSocket but allow fallback to prevent 400 errors
  pingTimeout: 20000,
  pingInterval: 10000
});

setIO(io);

async function startServer() {
  const DEFAULT_PORT = process.env.BACKEND_PORT ||
    (process.env.NODE_ENV === 'production'
      ? (process.env.PORT || 5000)
      : 6001);

  console.error(`🚀 ULTRA-FAST BOOT: Starting server bind sequence for port ${DEFAULT_PORT}...`);

  // Start the server ONLY if not already listening (prevents Passenger/Double-init crashes)
  if (!server.listening) {
    try {
      server.listen(DEFAULT_PORT, () => {
        console.error(`🚀 Server bound to port ${DEFAULT_PORT} - REBOOT SUCCESSFUL - Version: ${Date.now()}`);

        // DEFERRED INITIALIZATION: Start heavy services after the port is open
        setImmediate(async () => {
          try {
            console.error('🔄 [Init] Beginning deferred service initialization...');

            // Register routes before database checks so a slow or unavailable DB
            // does not leave every API request stuck behind the startup guard.
            initializeRoutes(app);

            // 1. Initialize Database Connection & Sync
            const { testConnection } = require('./database/database');
            try {
              await testConnection();
              console.error('✅ Database connected and verified successfully');
            } catch (dbError) {
              console.error('⚠️ Critical Database Initialization Failure:', dbError.message);
            }

            // 2.5 Initialize Loyalty Points System
            try {
              const loyaltyService = require('./modules/loyalty/services/LoyaltyPointsService');
              await loyaltyService.initializeConfig();
              console.error('✅ Loyalty Points System initialized');
            } catch (loyaltyErr) {
              console.error('⚠️ Loyalty Points initialization warning:', loyaltyErr.message);
            }

            // 3. Initialize Socket.IO connection handling
            io.on('connection', (socket) => {
              console.log('Client connected:', socket.id);

              socket.on('join_user', (userId) => {
                if (userId) {
                  socket.join(`user_${userId}`);
                  socket.join(`user:${userId}`);
                  console.log(`User ${userId} joined their room`);
                }
              });

              socket.on('join_admin', () => {
                socket.join('admin_room');
                socket.join('admin');
                console.log('Admin connected to admin room');
              });

              socket.on('delivery_message_send', async (data) => {
                const { receiverId } = data;
                io.to(`user_${receiverId}`).emit('delivery_message_receive', data);
              });

              socket.on('delivery_typing', (data) => {
                const { receiverId, orderId, isTyping } = data;
                io.to(`user_${receiverId}`).emit('delivery_typing_receive', {
                  senderId: data.senderId,
                  orderId,
                  isTyping
                });
              });

              socket.on('disconnect', () => {
                console.log('Client disconnected:', socket.id);
              });
            });

            console.error('🔄 Initializing deferred services (WhatsApp, Redis, Workers, Cron)...');

            // 4. Initialize Cache (Redis)
            try {
              const cache = require('./scripts/services/cacheService');
              await cache.connect();
            } catch (cacheErr) {
              console.error('⚠️ Redis initialization skipped:', cacheErr.message);
            }

            // 5. Initialize OTP services (including WhatsApp Free Client)
            require('./utils/messageService');

            const { initScheduledTasks } = require('./cron/scheduledTasks');
            initScheduledTasks();

            // 6. Start Heavy Workers
            const { startBatchAutomation } = require('./services/batchAutomation');
            const { runAutoHandoverWorker } = require('./services/autoHandoverService');
            startBatchAutomation();
            runAutoHandoverWorker();

            console.error('✨ ALL SERVICES INITIALIZED. Application is fully operational.');
          } catch (deferredErr) {
            console.error('⚠️ Critical Error during deferred initialization:', deferredErr.message);
            console.error('Stack:', deferredErr.stack);
          }
        });
      });
    } catch (listenError) {
      if (listenError.message.includes('once') || listenError.code === 'EADDRINUSE') {
        console.error('ℹ️ Server already listening or binding, skipping extra listen call.');
      } else {
        throw listenError;
      }
    }
  } else {
    console.error('ℹ️ Server already listening (Passenger managed), skipping manual listen call.');
    // Defer initialization for managed environments
    setImmediate(async () => {
      try {
        // Register routes before the database check; the API should not remain
        // globally unavailable while the database is recovering.
        initializeRoutes(app);

        const { testConnection } = require('./database/database');
        await testConnection();

        // Initialize Loyalty Points System
        try {
          const loyaltyService = require('./modules/loyalty/services/LoyaltyPointsService');
          await loyaltyService.initializeConfig();
          console.error('✅ Loyalty Points System initialized (managed)');
        } catch (loyaltyErr) {
          console.error('⚠️ Loyalty Points initialization warning:', loyaltyErr.message);
        }

        const cache = require('./scripts/services/cacheService');
        await cache.connect();

        require('./utils/messageService');
        const { initScheduledTasks } = require('./cron/scheduledTasks');
        initScheduledTasks();

        const { startBatchAutomation } = require('./services/batchAutomation');
        const { runAutoHandoverWorker } = require('./services/autoHandoverService');
        startBatchAutomation();
        runAutoHandoverWorker();
        console.error('✨ Managed environment initialization complete.');
      } catch (err) {
        console.error('⚠️ Error in Passenger deferred init:', err.message);
        console.error('Stack:', err.stack);
      }
    });
  }

  // Handle server errors
  server.on('error', (err) => {
    console.error('❌ Server error:', err);
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${DEFAULT_PORT} is already in use.`);
    }
  });

  // Handle unhandled promise rejections
  process.on('unhandledRejection', (err) => {
    console.error('UNHANDLED REJECTION! 💥', err.name, err.message);
  });

  // Handle SIGTERM
  process.on('SIGTERM', () => {
    console.log('SIGTERM received. Shutting down gracefully');
    server.close(() => console.log('Process terminated'));
  });
}

// Singleton Startup Protector
if (global.__serverStarted) {
  console.log('ℹ️ Module re-entry detected, skipping startup.');
} else {
  global.__serverStarted = true;
  startServer();
}

// Export for cPanel/Passenger
module.exports = app;
