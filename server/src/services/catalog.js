const { z } = require('zod');
const Category = require('../models/Category');
const Product = require('../models/Product');
const { HttpError, missing, validate, identifier, objectId, slug, text, paging, escaped } = require('../utils/http');

const sorts = {
  newest: { createdAt: -1, _id: -1 },
  'price-asc': { price: 1, _id: 1 },
  'price-desc': { price: -1, _id: 1 },
  rating: { rating: -1, numReviews: -1, _id: 1 },
  popularity: { sold: -1, numReviews: -1, rating: -1, _id: 1 },
};
const listInput = z.object({
  ...paging,
  q: z.string().trim().max(100).optional(),
  category: identifier.optional(),
  tag: text(1, 40).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  availability: z.enum(['in-stock', 'out-of-stock']).optional(),
  sort: z.enum(Object.keys(sorts)).default('newest'),
  collection: z.enum(['trending', 'offers']).optional(),
  exclude: objectId.optional(),
});
const imagePath = z.string().regex(/^\/(?:uploads|catalog-media)\/[a-z0-9-]+\.webp$/);
const productInput = z.object({
  slug,
  name: text(2, 160),
  description: text(10, 4000),
  price: z.number().int().min(1).max(100000000),
  compareAtPrice: z.number().int().min(1).max(100000000).nullish(),
  category: objectId,
  stock: z.number().int().min(0).max(100000),
  images: z.array(imagePath).min(1).max(8),
  tags: z.array(text(1, 40).transform((tag) => tag.toLowerCase())).max(20).default([]),
  featured: z.boolean().default(false),
  active: z.boolean().default(true),
}).refine((value) => !value.compareAtPrice || value.compareAtPrice > value.price, 'Original price must exceed current price.');
const categoryInput = z.object({ name: text(2, 60), slug, image: imagePath.or(z.literal('')).default(''), description: z.string().trim().max(500).default(''), active: z.boolean().default(true) });
const categoryFields = 'name slug image';

function byIdentifier(value) {
  const key = validate(identifier, value);
  return objectId.safeParse(key).success ? { $or: [{ _id: key }, { slug: key }] } : { slug: key };
}

async function listProducts(input, admin = false) {
  const { page, limit, q, category, tag, minPrice, maxPrice, rating, availability, sort, collection, exclude } = validate(listInput, input);
  const filter = admin ? {} : { active: true };
  if (category) {
    const match = await Category.findOne(byIdentifier(category)).select('_id');
    if (!match) return { products: [], total: 0, page, pages: 0 };
    filter.category = match._id;
  }
  if (q) {
    filter.$and = q.split(/\s+/).slice(0, 8).map((word) => {
      const regex = new RegExp(escaped(word), 'i');
      return { $or: [{ name: regex }, { description: regex }, { tags: regex }] };
    });
  }
  if (tag) filter.tags = tag.toLowerCase();
  if (rating !== undefined) filter.rating = { $gte: rating };
  if (availability) filter.stock = availability === 'in-stock' ? { $gt: 0 } : 0;
  if (minPrice !== undefined || maxPrice !== undefined) {
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) throw new HttpError(400, 'Minimum price cannot exceed maximum price.');
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }
  if (exclude) filter._id = { $ne: exclude };
  if (collection === 'trending') filter.featured = true;
  if (collection === 'offers') filter.compareAtPrice = { $gt: 0 };
  const [products, total] = await Promise.all([
    Product.find(filter).sort(sorts[sort]).skip((page - 1) * limit).limit(limit).populate('category', categoryFields).lean(),
    Product.countDocuments(filter),
  ]);
  return { products, total, page, pages: Math.ceil(total / limit) };
}

async function productDetail(id) {
  const product = await Product.findOne({ ...byIdentifier(id), active: true }).select('+reviews').populate('category', categoryFields).lean();
  if (!product) throw missing('Product');
  product.reviews = product.reviews.slice().reverse().map(({ user: _user, ...review }) => review);
  return product;
}

async function addReview(id, user, input) {
  const { rating, comment } = validate(z.object({ rating: z.number().int().min(1).max(5), comment: text(5, 1000) }), input);
  const product = await Product.findOne({ ...byIdentifier(id), active: true }).select('+reviews');
  if (!product) throw missing('Product');
  if (product.reviews.some((review) => review.user?.equals(user._id))) throw new HttpError(409, 'You already reviewed this product.');
  if (product.reviews.length >= 1000) throw new HttpError(409, 'This product has reached its review limit.');
  product.reviews.push({ user: user._id, name: user.name, rating, comment });
  product.numReviews = product.reviews.length;
  product.rating = product.reviews.reduce((total, review) => total + review.rating, 0) / product.numReviews;
  await product.save();
  return productDetail(id);
}

async function saveProduct(input, id) {
  const data = validate(productInput, input);
  if (!await Category.exists({ _id: data.category, ...(data.active ? { active: true } : {}) })) throw new HttpError(400, 'Select a valid category that is active when listed.');
  const product = id ? await Product.findById(validate(objectId, id)) : new Product();
  if (!product) throw missing('Product');
  product.set({ ...data, tags: [...new Set(data.tags)], compareAtPrice: data.compareAtPrice || undefined });
  return product.save();
}

async function saveCategory(input, id) {
  const data = validate(categoryInput, input);
  const category = id ? await Category.findById(validate(objectId, id)) : new Category();
  if (!category) throw missing('Category');
  if (!data.active && await Product.exists({ category: category._id, active: true })) {
    throw new HttpError(409, 'Move or archive active products before disabling this category.');
  }
  return category.set(data).save();
}

module.exports = { byIdentifier, listProducts, productDetail, addReview, saveProduct, saveCategory, categoryFields };
