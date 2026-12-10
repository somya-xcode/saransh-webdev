const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { authController } = require('../controllers/auth');

function authRoutes(auth) {
  const router = Router();
  const controller = authController(auth);
  const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 45, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { message: 'Too many sign-in attempts. Try again in a few minutes.' } });
  router.post('/register', limit, controller.register);
  router.post('/login', limit, controller.login);
  router.get('/me', auth.requireUser, controller.me);
  router.post('/logout', controller.logout);
  return router;
}

module.exports = { authRoutes };
