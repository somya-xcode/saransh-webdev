const { Router } = require('express');
const { recommend } = require('../services/recommendations');

const router = Router();
router.get('/', async (req, res) => res.json(await recommend()));
router.get('/:productId', async (req, res) => res.json(await recommend(req.params.productId)));

module.exports = router;
