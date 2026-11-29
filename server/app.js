const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { env } = require('./config/env');
const { apiLimiter } = require('./middleware/rateLimiter');
const { noSqlSanitizer } = require('./utils/sanitizer');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth.routes');
const companyRoutes = require('./routes/company.routes');
const offerRoutes = require('./routes/offer.routes');
const publicRoutes = require('./routes/public.routes');
const consentRoutes = require('./routes/consent.routes');
const notificationRoutes = require('./routes/notification.routes');
const auditRoutes = require('./routes/audit.routes');
const governanceRoutes = require('./routes/governance.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const passportRoutes = require('./routes/passport.routes');

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(noSqlSanitizer);
app.use('/api', apiLimiter);

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    status: 'ok',
    dbConnected: mongoose.connection.readyState === 1,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/consent', consentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/governance', governanceRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/passports', passportRoutes);

const clientBuildPath = path.resolve(__dirname, '..', 'client', 'dist');
const clientIndexPath = path.join(clientBuildPath, 'index.html');

if (fs.existsSync(clientIndexPath)) {
  app.use(express.static(clientBuildPath));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      return next();
    }
    if (!req.accepts('html')) {
      return next();
    }
    return res.sendFile(clientIndexPath);
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
