const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { readConfig } = require('../config/env');
const { connectDatabase } = require('../config/db');
const User = require('../models/User');
const { validate, email } = require('../utils/http');

const input = z.object({
  email,
  password: z.string().min(12, 'Use at least 12 characters.').refine((value) => Buffer.byteLength(value) <= 72, 'Use at most 72 bytes.'),
});

async function ensureAdmin(address, secret) {
  const credentials = validate(input, { email: address, password: secret });
  if (await User.exists({ email: credentials.email, role: 'admin' })) return false;
  if (await User.exists({ email: credentials.email })) throw new Error('That email already belongs to a customer. Choose another email.');
  await User.create({ name: 'ShopZen Administrator', email: credentials.email, password: await bcrypt.hash(credentials.password, 12), role: 'admin' });
  return true;
}

async function main() {
  await connectDatabase(readConfig().mongoUri);
  await User.init();
  const created = await ensureAdmin(process.env.AURA_ADMIN_EMAIL, process.env.AURA_ADMIN_PASSWORD);
  console.log(created ? 'ShopZen administrator created.' : 'That administrator already exists.');
}

if (require.main === module) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}

module.exports = { ensureAdmin };
