const bcrypt = require('bcryptjs');
const { z } = require('zod');
const User = require('../models/User');
const { HttpError, validate, text, email } = require('../utils/http');

const password = z.string().min(8, 'Use at least 8 characters.').refine((value) => Buffer.byteLength(value) <= 72, 'Password is too long.');
const registerInput = z.object({ name: text(2, 100), email, password, confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, { path: ['confirmPassword'], message: 'Passwords must match.' });
const loginInput = z.object({ email, password: z.string().min(1).refine((value) => Buffer.byteLength(value) <= 72) });
const fallbackHash = bcrypt.hashSync('not-an-account-password', 12);
const publicUser = ({ _id, name, email, role }) => ({ _id, name, email, role });

function authController(auth) {
  return {
    async register(req, res) {
      const input = validate(registerInput, req.body);
      if (await User.exists({ email: input.email })) throw new HttpError(409, 'An account already uses that email.');
      const user = await User.create({ name: input.name, email: input.email, password: await bcrypt.hash(input.password, 12) });
      auth.setSession(res, user);
      res.status(201).json(publicUser(user));
    },
    async login(req, res) {
      const input = validate(loginInput, req.body);
      const user = await User.findOne({ email: input.email }).select('+password +sessionVersion');
      const valid = await bcrypt.compare(input.password, user?.password || fallbackHash);
      if (!user || !valid || user.disabled) throw new HttpError(401, 'Email or password is incorrect.');
      auth.setSession(res, user);
      res.json(publicUser(user));
    },
    me(req, res) { res.json(publicUser(req.user)); },
    async logout(req, res) {
      const user = await auth.loadUser(req);
      if (user) await User.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } });
      auth.clearSession(res);
      res.sendStatus(204);
    },
  };
}

module.exports = { authController, password };
