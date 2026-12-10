const { createHash } = require('node:crypto');
const mongoose = require('mongoose');
const { z } = require('zod');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { Order, statuses } = require('../models/Order');
const { HttpError, missing, validate, objectId, text, email, paging } = require('../utils/http');

const source = z.object({ direct: z.object({ id: objectId.transform((id) => id.toLowerCase()), quantity: z.number().int().min(1).max(99) }).optional() });
const checkout = source.extend({
  key: z.uuid(),
  quoteId: z.string().regex(/^[a-f0-9]{64}$/),
  shippingAddress: z.object({
    name: text(2, 100), email, phone: z.string().trim().regex(/^(?:\+91[ -]?)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number.'),
    address: text(8, 300), city: text(2, 80), state: text(2, 80),
    postalCode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a six-digit PIN code.'),
  }),
});

const transitions = {
  pending: [], confirmed: ['processing', 'cancelled'], processing: ['shipped', 'cancelled'],
  shipped: ['delivered'], delivered: [], cancelled: [],
};

async function quoteOrder(user, { direct }, session) {
  const cart = direct ? null : await Cart.findOne({ user }).session(session || null).lean();
  const sourceItems = direct ? [{ product: direct.id, quantity: direct.quantity }] : cart?.items || [];
  if (!sourceItems.length) throw new HttpError(400, 'Your bag is empty.');
  const products = await Product.find({ _id: { $in: sourceItems.map((item) => item.product) }, active: true }).session(session || null).lean();
  const byId = new Map(products.map((product) => [String(product._id), product]));
  const items = sourceItems.flatMap(({ product: id, quantity }) => {
    const product = byId.get(String(id));
    if (!product && direct) throw missing('Product');
    if (!product) return [];
    if (product.stock < quantity) throw new HttpError(409, `Only ${product.stock} available for ${product.name}.`);
    return [{ product: product._id, quantity, name: product.name, image: product.images[0], price: product.price }];
  });
  if (!items.length) throw new HttpError(400, 'Your bag has no available products.');
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = subtotal < 199900 ? 7900 : 0;
  const totalAmount = subtotal + deliveryFee;
  const quoteId = createHash('sha256').update(JSON.stringify([items, deliveryFee, !!direct])).digest('hex');
  return { items, subtotal, deliveryFee, totalAmount, quoteId };
}

async function updateInventory(items, stockDirection, soldDirection, session) {
  for (const item of items) {
    const filter = { _id: item.product };
    if (stockDirection < 0) Object.assign(filter, { active: true, stock: { $gte: item.quantity } });
    const result = await Product.updateOne(filter, { $inc: { stock: stockDirection * item.quantity, sold: soldDirection * item.quantity, __v: 1 } }, { session });
    if (!result.matchedCount && stockDirection < 0) throw new HttpError(409, `${item.name} is no longer available in that quantity.`);
  }
}

async function consumeCart(user, lines, session) {
  const cart = await Cart.findOne({ user }).session(session);
  if (!cart) return;
  const ordered = new Map(lines.map((line) => [String(line.product), line.quantity]));
  for (const item of cart.items) item.quantity -= ordered.get(String(item.product)) || 0;
  cart.items = cart.items.filter((item) => item.quantity > 0);
  await cart.save({ session });
}

async function prepareOrder(user, input, paymentMethod, session) {
  const existing = await Order.findOne({ user, checkoutKey: input.key }).select('+razorpayOrderId +gatewayState').session(session);
  if (existing) {
    if (existing.paymentMethod !== paymentMethod) throw new HttpError(409, 'This checkout already uses another payment method.');
    return { order: existing, created: false };
  }
  const { quoteId, ...quote } = await quoteOrder(user, input, session);
  if (quoteId !== input.quoteId) throw new HttpError(409, 'Your bag or prices changed. Review the updated order before continuing.');
  const online = paymentMethod === 'razorpay';
  await updateInventory(quote.items, -1, online ? 0 : 1, session);
  if (!input.direct && !online) await consumeCart(user, quote.items, session);
  const orderStatus = online ? 'pending' : 'confirmed';
  const [order] = await Order.create([{ ...quote, user, checkoutKey: input.key, cartCheckout: !input.direct,
    shippingAddress: input.shippingAddress, paymentMethod, orderStatus, history: [{ status: orderStatus }],
    ...(online ? { gatewayState: 'creating', reservationExpiresAt: new Date(Date.now() + 20 * 60 * 1000) } : {}),
  }], { session });
  return { order, created: true };
}

function visibleOrder(order) {
  const row = typeof order.toObject === 'function' ? order.toObject() : { ...order };
  for (const field of ['checkoutKey', 'cartCheckout', 'gatewayState', 'razorpayOrderId', 'razorpayPaymentId', '__v']) delete row[field];
  return row;
}

async function placeOrder(user, input, method) {
  try {
    return await mongoose.connection.transaction((session) => prepareOrder(user, input, method, session));
  } catch (error) {
    if (error.code !== 11000) throw error;
    const order = await Order.findOne({ user, checkoutKey: input.key, paymentMethod: method }).select('+razorpayOrderId +gatewayState');
    if (!order) throw error;
    return { order, created: false };
  }
}

async function listUserOrders(user, query) {
  const { page, limit } = validate(z.object(paging), query);
  const filter = { user };
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  return { orders, page, pages: Math.ceil(total / limit), total };
}

async function updateOrder(id, input) {
  const data = validate(z.object({ status: z.enum(statuses).optional(), paymentStatus: z.literal('paid').optional() })
    .refine((value) => value.status || value.paymentStatus, 'Choose an order or payment update.'), input);
  return mongoose.connection.transaction(async (session) => {
    const order = await Order.findById(validate(objectId, id)).session(session);
    if (!order) throw missing('Order');
    if (data.status && data.status !== order.orderStatus) {
      if (!transitions[order.orderStatus].includes(data.status)) throw new HttpError(409, 'That order status transition is not allowed.');
      if (data.status === 'cancelled') {
        if (order.paymentMethod === 'razorpay' && order.paymentStatus !== 'refunded') throw new HttpError(409, 'Wait for the Razorpay refund before cancelling.');
        await updateInventory(order.items, 1, -1, session);
      }
      order.orderStatus = data.status;
      order.history.push({ status: data.status });
    }
    if (data.paymentStatus && order.paymentStatus !== 'paid') {
      if (order.paymentMethod !== 'cod' || order.orderStatus !== 'delivered') throw new HttpError(409, 'Only delivered Cash on Delivery orders can be marked paid manually.');
      order.paymentStatus = 'paid';
    }
    await order.save({ session });
    return visibleOrder(order);
  });
}

module.exports = { source, checkout, quoteOrder, placeOrder, visibleOrder, listUserOrders, updateOrder, consumeCart, updateInventory, transitions };
