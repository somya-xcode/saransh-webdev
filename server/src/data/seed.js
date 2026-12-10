const mongoose = require('mongoose');
const { readConfig } = require('../config/env');
const { connectDatabase } = require('../config/db');
const Category = require('../models/Category');
const Product = require('../models/Product');
const User = require('../models/User');
const { ensureAdmin } = require('./create-admin');

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Sample seeding is for development only.');
  const { categories, products } = require('./catalog.json');
  await connectDatabase(readConfig().mongoUri);
  await Promise.all([Category.init(), Product.init(), User.init()]);
  const categoriesBySlug = new Map();
  for (const category of categories) {
    const stored = await Category.findOneAndUpdate({ slug: category.slug }, { $setOnInsert: category }, { upsert: true, new: true });
    categoriesBySlug.set(stored.slug, stored._id);
  }
  const featured = new Set();
  const operations = products.map((product, index) => {
    const firstInCategory = !featured.has(product.category);
    featured.add(product.category);
    const { reviews } = product;
    const row = { ...product, category: categoriesBySlug.get(product.category),
      rating: reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0,
      numReviews: reviews.length, createdAt: new Date(Date.UTC(2025, 11, 1 + index)),
      featured: firstInCategory || index % 8 === 0 };
    if (index % 3 === 0) row.compareAtPrice = Math.ceil(row.price * 1.24 / 100) * 100;
    return { updateOne: { filter: { slug: row.slug }, update: { $setOnInsert: row }, upsert: true, timestamps: false } };
  });
  await Product.bulkWrite(operations);
  const address = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (address || password) await ensureAdmin(address, password);
  console.log(`ShopZen seed finished: ${products.length} products across ${categories.length} categories.`);
}

seed().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
