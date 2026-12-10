const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const { onError } = require('./middleware/errors');
const { HttpError } = require('./utils/http');
const { createPayments } = require('./services/payments');

function createApp(config, gateway) {
  const app = express();
  const payments = createPayments(config.razorpay || {}, gateway);
  app.locals.payments = payments;
  app.set('trust proxy', config.trustProxy || false);
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
      scriptSrcAttr: ["'none'"],
      frameSrc: ['https://*.razorpay.com'],
      connectSrc: ["'self'", 'https://*.razorpay.com'],
      imgSrc: ["'self'", 'data:', 'https://*.razorpay.com'],
      upgradeInsecureRequests: config.secureCookie ? [] : null,
    } },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  }));
  app.use(cors({ origin: config.clientOrigin, credentials: true }));
  app.post('/api/webhooks/razorpay', express.raw({ type: 'application/json', limit: '128kb' }), async (req, res) => {
    await payments.webhook(req.body, req.get('x-razorpay-signature'));
    res.sendStatus(204);
  });
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('origin');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        (req.get('sec-fetch-site') === 'cross-site' || (origin && origin !== config.clientOrigin))) {
      throw new HttpError(403, 'Request origin is not allowed.');
    }
    next();
  });
  app.get('/api/health', (req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
  });
  app.use('/uploads', express.static(config.uploadDir, { immutable: true, maxAge: '1y', dotfiles: 'deny', index: false }));
  app.use('/catalog-media', express.static(config.catalogDir, { maxAge: '1d', dotfiles: 'deny', index: false }));
  const mountApis = require('./routes');
  mountApis(app, config, payments);
  app.use('/api', (req, res) => res.status(404).json({ message: 'API endpoint not found.' }));
  if (config.clientDir && fs.existsSync(path.join(config.clientDir, 'index.html'))) {
    app.use(express.static(config.clientDir));
    app.get('/{*path}', (req, res, next) => {
      if (path.extname(req.path) || req.path.startsWith('/uploads') || req.path.startsWith('/catalog-media')) return next();
      res.sendFile(path.join(config.clientDir, 'index.html'));
    });
  }
  app.use((req, res) => res.status(404).json({ message: 'Resource not found.' }));
  app.use(onError);
  return app;
}

module.exports = { createApp };
