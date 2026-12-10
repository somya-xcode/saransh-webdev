const { z } = require('zod');
const User = require('../models/User');
const Product = require('../models/Product');
const { Order, statuses } = require('../models/Order');
const { validate, missing, objectId, paging, escaped } = require('../utils/http');

async function stats(req, res) {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const [products, users, orders, pending, recent, sales] = await Promise.all([
    Product.countDocuments({ active: true }), User.countDocuments(), Order.countDocuments(),
    Order.countDocuments({ orderStatus: { $in: ['pending', 'confirmed'] } }),
    Order.find().sort({ createdAt: -1 }).limit(5).lean(),
    Order.aggregate([{ $match: { paymentStatus: 'paid', orderStatus: { $ne: 'cancelled' } } }, { $facet: {
      total: [{ $group: { _id: null, amount: { $sum: '$totalAmount' } } }],
      monthly: [{ $match: { createdAt: { $gte: from } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, amount: { $sum: '$totalAmount' } } }, { $sort: { _id: 1 } }],
    } }]),
  ]);
  res.json({ products, users, orders, pending, recent, totalSales: sales[0]?.total[0]?.amount || 0, monthlySales: sales[0]?.monthly || [] });
}

async function pageOf(Model, filter, page, limit) {
  const [items, total] = await Promise.all([
    Model.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(), Model.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.ceil(total / limit) };
}

const search = z.string().trim().max(100).optional();
async function orders(req, res) {
  const { page, limit, q, status } = validate(z.object({ ...paging, q: search, status: z.enum(statuses).optional() }), req.query);
  const filter = {};
  if (status) filter.orderStatus = status;
  if (q) {
    const regex = new RegExp(escaped(q), 'i');
    filter.$or = [{ 'shippingAddress.name': regex }, { 'shippingAddress.email': regex }];
    if (objectId.safeParse(q).success) filter.$or.push({ _id: q });
    else if (/^[a-f0-9]{8}$/i.test(q)) filter.$or.push({ $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: `${q.toLowerCase()}$` } } });
  }
  res.json(await pageOf(Order, filter, page, limit));
}

async function customers(req, res) {
  const { page, limit, q } = validate(z.object({ ...paging, q: search }), req.query);
  const filter = { role: 'customer' };
  if (q) {
    const regex = new RegExp(escaped(q), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }
  res.json(await pageOf(User, filter, page, limit));
}

async function updateCustomer(req, res) {
  const _id = validate(objectId, req.params.id);
  const { disabled } = validate(z.object({ disabled: z.boolean() }), req.body);
  const user = await User.findOneAndUpdate({ _id, role: 'customer' }, { $set: { disabled }, $inc: { sessionVersion: 1 } }, { new: true });
  if (!user) throw missing('Customer');
  res.json(user);
}

module.exports = { stats, orders, customers, updateCustomer };
