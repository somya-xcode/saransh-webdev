const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const Wishlist = require('../models/Wishlist');
const { HttpError, missing } = require('../utils/http');

const productFields = 'name slug images price compareAtPrice category stock rating numReviews';
const populate = { path: 'products', match: { active: true }, select: productFields, populate: { path: 'category', select: 'name slug' } };

async function cartView(user, session) {
  const cart = await Cart.findOne({ user }).session(session || null).lean();
  if (!cart) return { items: [] };
  const products = await Product.find({ _id: { $in: cart.items.map((item) => item.product) }, active: true })
    .select(productFields).session(session || null).lean();
  const byId = new Map(products.map((product) => [String(product._id), product]));
  return { items: cart.items.flatMap((item) => {
    const product = byId.get(String(item.product));
    return product ? [{ product, quantity: item.quantity }] : [];
  }) };
}

async function wishlistView(user, session) {
  const list = await Wishlist.findOne({ user }).session(session || null).populate(populate).lean();
  return { products: list?.products || [] };
}

async function changeCart(user, additions, mode, { mergeKey, session } = {}) {
  if (!session) return mongoose.connection.transaction((transaction) => changeCart(user, additions, mode, { mergeKey, session: transaction }));
  let cart = await Cart.findOne({ user }).select('+mergeKeys').session(session);
  if (!cart) cart = new Cart({ user });
  if (mergeKey && cart.mergeKeys.includes(mergeKey)) return cartView(user, session);
  const ids = [...new Set([...cart.items.map((item) => String(item.product)), ...additions.map((item) => item.productId)])];
  const available = await Product.find({ _id: { $in: ids }, active: true }).select('stock name').session(session).lean();
  const byId = new Map(available.map((product) => [String(product._id), product]));
  const quantities = new Map(cart.items.filter((item) => byId.has(String(item.product))).map((item) => [String(item.product), item.quantity]));
  for (const { productId, quantity } of additions) {
    if (mode === 'remove') { quantities.delete(productId); continue; }
    const product = byId.get(productId);
    if (mode === 'merge' && !product?.stock) continue;
    if (!product) throw missing('Product');
    const requested = mode === 'set' ? quantity : (quantities.get(productId) || 0) + quantity;
    const max = Math.min(product.stock, 99);
    if (mode !== 'merge' && requested > max) throw new HttpError(409, `Only ${max} available for ${product.name}.`);
    quantities.set(productId, Math.min(requested, max));
  }
  if (quantities.size > 100) throw new HttpError(409, 'Your bag can contain up to 100 different products.');
  cart.items = [...quantities].map(([product, quantity]) => ({ product, quantity }));
  if (mergeKey) cart.mergeKeys = [...cart.mergeKeys.slice(-49), mergeKey];
  await cart.save({ session });
  return cartView(user, session);
}

async function changeWishlist(user, productId, add) {
  if (add) {
    if (!await Product.exists({ _id: productId, active: true })) throw missing('Product');
    await Wishlist.updateOne({ user }, { $addToSet: { products: productId } }, { upsert: true });
  } else {
    await Wishlist.updateOne({ user }, { $pull: { products: productId } });
  }
  return wishlistView(user);
}

async function moveToCart(user, productId) {
  return mongoose.connection.transaction(async (session) => {
    if (!await Wishlist.exists({ user, products: productId }).session(session)) throw missing('Saved product');
    const cart = await changeCart(user, [{ productId, quantity: 1 }], 'add', { session });
    await Wishlist.updateOne({ user }, { $pull: { products: productId } }, { session });
    return { cart, wishlist: await wishlistView(user, session) };
  });
}

module.exports = { cartView, wishlistView, changeCart, changeWishlist, moveToCart };
