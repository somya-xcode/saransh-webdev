const path = require('node:path');

require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

function readConfig() {
  const production = process.env.NODE_ENV === 'production';
  const config = {
    production,
    port: Number(process.env.PORT || 5000),
    mongoUri: process.env.MONGODB_URI,
    jwtSecret: process.env.JWT_SECRET,
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    secureCookie: process.env.COOKIE_SECURE === undefined ? production : process.env.COOKIE_SECURE === 'true',
    trustProxy: Number(process.env.TRUST_PROXY || 0),
    uploadDir: path.resolve(__dirname, '../..', process.env.UPLOAD_DIR || 'uploads'),
    clientDir: path.resolve(__dirname, '../../../client/dist'),
    catalogDir: path.resolve(__dirname, '../../assets/catalog'),
    razorpay: {
      keyId: process.env.RAZORPAY_KEY_ID,
      keySecret: process.env.RAZORPAY_KEY_SECRET,
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
    },
  };
  if (!config.mongoUri) throw new Error('MONGODB_URI is required.');
  if (!config.jwtSecret || config.jwtSecret.length < 32) throw new Error('JWT_SECRET must have at least 32 characters.');
  return config;
}

module.exports = { readConfig };
