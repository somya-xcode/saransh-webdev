const { Router } = require('express');
const { Order } = require('../models/Order');
const { source, checkout, quoteOrder, placeOrder, visibleOrder, listUserOrders } = require('../services/orders');
const { objectId, validate, missing } = require('../utils/http');
const { paymentRoutes } = require('./payments');

function orderRoutes({ requireUser }, payments) {
  const router = Router();
  router.use(requireUser);
  paymentRoutes(router, payments);
  router.post('/quote', async (req, res) => res.json(await quoteOrder(req.user._id, validate(source, req.body || {}))));
  router.post('/', async (req, res) => {
    const result = await placeOrder(req.user._id, validate(checkout, req.body), 'cod');
    res.status(result.created ? 201 : 200).json(visibleOrder(result.order));
  });
  router.get('/myorders', async (req, res) => res.json(await listUserOrders(req.user._id, req.query)));
  router.get('/:id', async (req, res) => {
    const order = await Order.findOne({ _id: validate(objectId, req.params.id), user: req.user._id });
    if (!order) throw missing('Order');
    res.json(visibleOrder(order));
  });
  return router;
}

module.exports = { orderRoutes };
