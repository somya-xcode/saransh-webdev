const { Router } = require('express');
const Category = require('../models/Category');
const { listProducts, productDetail, addReview } = require('../services/catalog');

function catalogRoutes({ requireUser }) {
  const router = Router();
  router.get('/categories', async (req, res) => res.json(await Category.find({ active: true }).sort('name').lean()));
  router.get('/products', async (req, res) => res.json(await listProducts(req.query)));
  router.get('/products/:id', async (req, res) => res.json(await productDetail(req.params.id)));
  router.post('/products/:id/reviews', requireUser, async (req, res) => {
    res.status(201).json(await addReview(req.params.id, req.user, req.body));
  });
  return router;
}

module.exports = { catalogRoutes };
