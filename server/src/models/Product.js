const { Schema, model } = require('mongoose');

const integer = { validator: Number.isSafeInteger, message: 'Expected a whole number.' };
const review = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User' },
  name: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5, validate: integer },
  comment: { type: String, required: true, maxlength: 1000 },
}, { timestamps: true });

// Monetary values use integer paise throughout the API and database.
const schema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, maxlength: 4000 },
  price: { type: Number, required: true, min: 1, max: 100000000, validate: integer },
  compareAtPrice: { type: Number, min: 1, max: 100000000, validate: [integer, {
    validator(value) { return value > this.price; }, message: 'Original price must exceed current price.',
  }] },
  category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
  images: { type: [String], validate: (images) => images.length >= 1 && images.length <= 8 },
  stock: { type: Number, required: true, min: 0, max: 100000, validate: integer },
  rating: { type: Number, min: 0, max: 5, default: 0 },
  numReviews: { type: Number, min: 0, default: 0, validate: integer },
  tags: { type: [String], default: [] },
  reviews: { type: [review], default: [], select: false },
  sold: { type: Number, default: 0, min: 0 },
  featured: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
}, { timestamps: true, optimisticConcurrency: true });

schema.index({ active: 1, createdAt: -1 });
schema.index({ active: 1, category: 1, price: 1 });
schema.index({ active: 1, sold: -1 });

module.exports = model('Product', schema);
