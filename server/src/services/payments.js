const { createHmac, timingSafeEqual } = require('node:crypto');
const mongoose = require('mongoose');
const Razorpay = require('razorpay');
const { Order } = require('../models/Order');
const { consumeCart, placeOrder, updateInventory, visibleOrder } = require('./orders');
const { HttpError, missing } = require('../utils/http');

function validSignature(secret, payload, signature) {
  if (typeof signature !== 'string' || !/^[a-f\d]{64}$/i.test(signature)) return false;
  return timingSafeEqual(Buffer.from(signature, 'hex'), createHmac('sha256', secret).update(payload).digest());
}

function createPayments(config, injectedGateway) {
  const { keyId, keySecret, webhookSecret } = config;
  const gateway = injectedGateway || (keyId && keySecret ? new Razorpay({ key_id: keyId, key_secret: keySecret }) : null);

  function requireGateway() {
    if (!gateway) throw new HttpError(503, 'Online payment is unavailable. Cash on Delivery is still available.');
  }

  async function fromGateway(request) {
    try { return await request(); } catch (error) {
      console.error('Razorpay request failed:', error.statusCode || error.code || 'gateway connection');
      throw new HttpError(502, 'The payment provider is temporarily unavailable. Please try again.');
    }
  }

  function details(order) {
    if (order.orderStatus !== 'pending' || order.reservationExpiresAt <= new Date()) throw new HttpError(409, 'This payment session has ended. Return to your orders to see its status.');
    if (!order.razorpayOrderId || order.gatewayState !== 'ready') throw new HttpError(409, 'The payment session is not ready. If it could not be opened, your reservation will expire automatically.');
    return { id: order._id, keyId, gatewayOrderId: order.razorpayOrderId, amount: order.totalAmount, currency: 'INR', shippingAddress: order.shippingAddress };
  }

  async function initiate(user, input) {
    requireGateway();
    await expireReservations();
    const { order, created } = await placeOrder(user, input, 'razorpay');
    if (created) {
      const createdOrder = await fromGateway(() => gateway.orders.create({ amount: order.totalAmount, currency: 'INR', receipt: String(order._id) }));
      if (createdOrder.amount !== order.totalAmount || createdOrder.currency !== 'INR' || !createdOrder.id) throw new HttpError(502, 'The gateway returned an invalid order.');
      order.razorpayOrderId = createdOrder.id;
      order.gatewayState = 'ready';
      await order.save();
    }
    return details(order);
  }

  async function findOnline(id, user) {
    const order = await Order.findOne({ _id: id, user, paymentMethod: 'razorpay' }).select('+razorpayOrderId +razorpayPaymentId +gatewayState');
    if (!order) throw missing('Online order');
    return order;
  }

  async function resume(id, user) {
    requireGateway();
    return details(await findOnline(id, user));
  }

  async function settle(gatewayOrderId, payment) {
    return mongoose.connection.transaction(async (session) => {
      const order = await Order.findOne({ razorpayOrderId: gatewayOrderId }).select('+razorpayPaymentId +cartCheckout').session(session);
      if (!order) return null;
      if (payment.order_id !== gatewayOrderId || payment.amount !== order.totalAmount || payment.currency !== 'INR' || !payment.id || payment.status !== 'captured') {
        throw new HttpError(400, 'Captured payment does not match this order.');
      }
      if (order.razorpayPaymentId) {
        if (order.razorpayPaymentId !== payment.id) throw new HttpError(409, 'Another payment is already linked to this order.');
        return visibleOrder(order);
      }
      order.razorpayPaymentId = payment.id;
      order.paymentStatus = 'paid';
      if (order.orderStatus === 'pending') {
        await updateInventory(order.items, 0, 1, session);
        if (order.cartCheckout) await consumeCart(order.user, order.items, session);
        order.orderStatus = 'confirmed';
        order.history.push({ status: 'confirmed' });
      }
      // A captured payment delivered after expiration is recorded on the cancelled order for refund.
      order.reservationExpiresAt = undefined;
      await order.save({ session });
      return visibleOrder(order);
    });
  }

  async function verify(user, { id, razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
    requireGateway();
    const order = await findOnline(id, user);
    if (!order.razorpayOrderId || order.razorpayOrderId !== razorpay_order_id ||
        !validSignature(keySecret, `${order.razorpayOrderId}|${razorpay_payment_id}`, razorpay_signature)) {
      throw new HttpError(400, 'Payment signature could not be verified.');
    }
    if (order.razorpayPaymentId === razorpay_payment_id) return visibleOrder(order);
    const payment = await fromGateway(() => gateway.payments.fetch(razorpay_payment_id));
    if (payment.status === 'authorized') throw new HttpError(409, 'Payment is authorised and awaiting capture. Check My orders for updates.');
    if (payment.id !== razorpay_payment_id) throw new HttpError(400, 'Payment identifier does not match.');
    return settle(order.razorpayOrderId, payment);
  }

  async function webhook(raw, signature) {
    if (!webhookSecret || !Buffer.isBuffer(raw) || !validSignature(webhookSecret, raw, signature)) throw new HttpError(400, 'Invalid webhook signature.');
    let event;
    try { event = JSON.parse(raw.toString()); } catch { throw new HttpError(400, 'Invalid webhook payload.'); }
    if (event.event === 'payment.captured' && event.payload?.payment?.entity) {
      const payment = event.payload.payment.entity;
      await settle(payment.order_id, payment);
    }
    if (event.event === 'refund.processed' && event.payload?.refund?.entity) {
      requireGateway();
      const { payment_id: paymentId } = event.payload.refund.entity;
      const payment = await fromGateway(() => gateway.payments.fetch(paymentId));
      if (payment.status === 'refunded' && payment.amount_refunded === payment.amount) {
        await Order.updateOne({ razorpayPaymentId: paymentId, razorpayOrderId: payment.order_id, paymentStatus: 'paid', totalAmount: payment.amount }, { paymentStatus: 'refunded' });
      }
    }
  }

  async function expireReservations() {
    const now = new Date();
    const expired = await Order.find({ orderStatus: 'pending', paymentMethod: 'razorpay', reservationExpiresAt: { $lte: now } }).select('_id').limit(25).lean();
    for (const { _id } of expired) {
      await mongoose.connection.transaction(async (session) => {
        const order = await Order.findOne({ _id, orderStatus: 'pending', reservationExpiresAt: { $lte: now } }).session(session);
        if (!order) return;
        await updateInventory(order.items, 1, 0, session);
        order.orderStatus = 'cancelled';
        order.paymentStatus = 'failed';
        order.history.push({ status: 'cancelled' });
        order.reservationExpiresAt = undefined;
        await order.save({ session });
      });
    }
  }

  return { enabled: !!gateway, initiate, resume, verify, webhook, expireReservations };
}

module.exports = { createPayments };
