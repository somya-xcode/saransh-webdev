const { Schema, model } = require('mongoose');

const schema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  disabled: { type: Boolean, default: false },
  sessionVersion: { type: Number, default: 0, select: false },
}, { timestamps: true });

module.exports = model('User', schema);
