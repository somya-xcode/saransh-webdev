const { Schema, model } = require('mongoose');

const statuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const paymentStatuses = ['pending', 'paid', 'failed', 'refunded'];
const money = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
const item = new Schema({
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  name: { type: String, required: true },
  image: String,
  price: money,
  quantity: { type: Number, required: true, min: 1, max: 99, validate: Number.isInteger },
}, { _id: false });

const shipping = new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, required: true },
  address: { type: String, required: true },
  city: { type: String, required: true },
  state: { type: String, required: true },
  postalCode: { type: String, required: true },
}, { _id: false });

const history = new Schema({
  status: { type: String, enum: statuses, required: true },
  at: { type: Date, default: Date.now },
}, { _id: false });

const schema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  checkoutKey: { type: String, required: true, select: false },
  cartCheckout: { type: Boolean, default: true, select: false },
  items: { type: [item], required: true, validate: (items) => items.length > 0 },
  shippingAddress: { type: shipping, required: true },
  subtotal: money,
  deliveryFee: money,
  totalAmount: money,
  paymentMethod: { type: String, enum: ['cod', 'razorpay'], required: true },
  paymentStatus: { type: String, enum: paymentStatuses, default: 'pending' },
  orderStatus: { type: String, enum: statuses, default: 'pending' },
  history: { type: [history], default: [] },
  razorpayOrderId: { type: String, unique: true, sparse: true, select: false },
  razorpayPaymentId: { type: String, unique: true, sparse: true, select: false },
  gatewayState: { type: String, enum: ['creating', 'ready'], select: false },
  reservationExpiresAt: Date,
}, { timestamps: true });

schema.index({ user: 1, checkoutKey: 1 }, { unique: true });
schema.index({ user: 1, createdAt: -1 });
schema.index({ orderStatus: 1, reservationExpiresAt: 1 });

module.exports = { Order: model('Order', schema), statuses };
