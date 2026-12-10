const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const Category = require('../models/Category');
const Product = require('../models/Product');
const { Order } = require('../models/Order');
const admin = require('../controllers/admin');
const { listProducts, saveProduct, saveCategory } = require('../services/catalog');
const { updateOrder, visibleOrder } = require('../services/orders');
const { receiveImages, saveImages } = require('../middleware/uploads');
const { missing, validate, objectId } = require('../utils/http');

function adminRoutes({ requireUser, requireAdmin }, config) {
  const router = Router();
  router.use(requireUser, requireAdmin);
  router.get('/stats', admin.stats);
  router.get('/products', async (req, res) => res.json(await listProducts(req.query, true)));
  router.post('/products', async (req, res) => res.status(201).json(await saveProduct(req.body)));
  router.put('/products/:id', async (req, res) => res.json(await saveProduct(req.body, req.params.id)));
  router.delete('/products/:id', async (req, res) => {
    const result = await Product.updateOne({ _id: validate(objectId, req.params.id) }, { $set: { active: false }, $inc: { __v: 1 } });
    if (!result.matchedCount) throw missing('Product');
    res.sendStatus(204);
  });
  router.get('/categories', async (req, res) => res.json(await Category.find().sort('name').lean()));
  router.post('/categories', async (req, res) => res.status(201).json(await saveCategory(req.body)));
  router.put('/categories/:id', async (req, res) => res.json(await saveCategory(req.body, req.params.id)));
  router.post('/uploads', rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false }), receiveImages,
    async (req, res) => res.status(201).json({ images: await saveImages(req.files, config.uploadDir) }));
  router.get('/orders', admin.orders);
  router.get('/orders/:id', async (req, res) => {
    const order = await Order.findById(validate(objectId, req.params.id));
    if (!order) throw missing('Order');
    res.json(visibleOrder(order));
  });
  router.put('/orders/:id/status', async (req, res) => res.json(await updateOrder(req.params.id, req.body)));
  router.get('/customers', admin.customers);
  router.patch('/customers/:id', admin.updateCustomer);
  return router;
}

module.exports = { adminRoutes };
