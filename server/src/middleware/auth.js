const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { HttpError } = require('../utils/http');

const cookieName = 'aura_session';
const lifetime = 60 * 60 * 24;

function createAuth(config) {
  const cookieOptions = { httpOnly: true, secure: config.secureCookie, sameSite: 'lax', path: '/api' };

  function setSession(res, user) {
    const token = jwt.sign({ version: user.sessionVersion || 0 }, config.jwtSecret, {
      subject: String(user._id), expiresIn: lifetime, issuer: 'aura', audience: 'aura-store', algorithm: 'HS256',
    });
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: lifetime * 1000 });
  }

  async function loadUser(req) {
    const token = req.cookies[cookieName];
    if (!token) return null;
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { issuer: 'aura', audience: 'aura-store', algorithms: ['HS256'] });
    } catch {
      return null;
    }
    const user = await User.findById(payload.sub).select('+sessionVersion');
    return user && !user.disabled && (user.sessionVersion || 0) === payload.version ? user : null;
  }

  async function requireUser(req, res, next) {
    req.user = await loadUser(req);
    if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
    next();
  }

  function requireAdmin(req, res, next) {
    if (req.user?.role !== 'admin') throw new HttpError(403, 'Administrator access is required.');
    next();
  }

  function clearSession(res) { res.clearCookie(cookieName, cookieOptions); }

  return { setSession, clearSession, loadUser, requireUser, requireAdmin };
}

module.exports = { createAuth };
