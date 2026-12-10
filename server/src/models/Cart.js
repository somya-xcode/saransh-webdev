const { Schema, model } = require('mongoose');

const item = new Schema({
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1, max: 99, validate: Number.isInteger },
}, { _id: false });

const schema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  items: { type: [item], default: [] },
  mergeKeys: { type: [String], default: [], select: false },
}, { timestamps: true });

module.exports = model('Cart', schema);
