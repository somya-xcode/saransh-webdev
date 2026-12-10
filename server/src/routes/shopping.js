const { Router } = require('express');
const { z } = require('zod');
const { objectId, validate } = require('../utils/http');
const { cartView, wishlistView, changeCart, changeWishlist, moveToCart } = require('../services/shopping');

const item = z.object({ productId: objectId.transform((id) => id.toLowerCase()), quantity: z.number().int().min(1).max(99) });
const merge = z.object({ key: z.uuid(), items: z.array(item).max(100) });

function shoppingRoutes({ requireUser }) {
  const router = Router();
  router.get('/cart', requireUser, async (req, res) => res.json(await cartView(req.user._id)));
  router.post('/cart', requireUser, async (req, res) => res.json(await changeCart(req.user._id, [validate(item, req.body)], 'add')));
  router.put('/cart', requireUser, async (req, res) => res.json(await changeCart(req.user._id, [validate(item, req.body)], 'set')));
  router.post('/cart/merge', requireUser, async (req, res) => {
    const { key, items } = validate(merge, req.body);
    res.json(await changeCart(req.user._id, items, 'merge', { mergeKey: key }));
  });
  router.delete('/cart/:productId', requireUser, async (req, res) => {
    res.json(await changeCart(req.user._id, [{ productId: validate(objectId, req.params.productId).toLowerCase() }], 'remove'));
  });
  router.get('/wishlist', requireUser, async (req, res) => res.json(await wishlistView(req.user._id)));
  router.post('/wishlist', requireUser, async (req, res) => res.json(await changeWishlist(req.user._id, validate(objectId, req.body?.productId), true)));
  router.delete('/wishlist/:productId', requireUser, async (req, res) => res.json(await changeWishlist(req.user._id, validate(objectId, req.params.productId), false)));
  router.post('/wishlist/:productId/move', requireUser, async (req, res) => res.json(await moveToCart(req.user._id, validate(objectId, req.params.productId).toLowerCase())));
  return router;
}

module.exports = { shoppingRoutes };
