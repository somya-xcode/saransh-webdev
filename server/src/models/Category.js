const { Schema, model } = require('mongoose');

const schema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  slug: { type: String, required: true, unique: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  image: { type: String, default: '' },
  description: { type: String, default: '', maxlength: 500 },
  active: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = model('Category', schema);
