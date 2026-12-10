const Product = require('../models/Product');
const { byIdentifier, categoryFields } = require('./catalog');
const { missing } = require('../utils/http');

async function recommend(identifier) {
  const anchor = await Product.findOne(identifier ? { ...byIdentifier(identifier), active: true } : { active: true, featured: true })
    .sort({ sold: -1, rating: -1, _id: 1 }).select('category tags price').lean();
  if (!anchor && identifier) throw missing('Product');
  if (!anchor) return Product.find({ active: true, stock: { $gt: 0 } }).sort({ sold: -1, rating: -1, _id: 1 }).limit(5).populate('category', categoryFields).lean();

  const [relativePrice, sharedTags, sameCategory] = [
    { $divide: [{ $abs: { $subtract: ['$price', anchor.price] } }, anchor.price] },
    { $size: { $setIntersection: ['$tags', anchor.tags] } },
    { $eq: ['$category', anchor.category] },
  ];
  const candidates = await Product.aggregate([
    { $match: { active: true, stock: { $gt: 0 }, _id: { $ne: anchor._id } } },
    { $project: { score: { $add: [{ $cond: [sameCategory, 3, 0] }, { $multiply: [2, sharedTags] },
      { $max: [0, { $subtract: [2, { $multiply: [2, relativePrice] }] }] }] }, rating: 1, sold: 1 } },
    { $sort: { score: -1, rating: -1, sold: -1, _id: 1 } }, { $limit: 5 },
  ]);
  const products = await Product.find({ active: true, _id: { $in: candidates.map(({ _id }) => _id) } }).populate('category', categoryFields).lean();
  const byId = new Map(products.map((product) => [String(product._id), product]));
  return candidates.map(({ _id }) => byId.get(String(_id))).filter(Boolean);
}

module.exports = { recommend };
