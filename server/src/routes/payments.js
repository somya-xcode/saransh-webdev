const { z } = require('zod');
const { objectId, validate } = require('../utils/http');
const { checkout } = require('../services/orders');

const verification = z.object({
  id: objectId,
  razorpay_order_id: z.string().regex(/^order_[a-zA-Z0-9]{1,48}$/),
  razorpay_payment_id: z.string().regex(/^pay_[a-zA-Z0-9]{1,48}$/),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

function paymentRoutes(router, payments) {
  router.get('/payment-options', (req, res) => res.json({ razorpay: payments.enabled }));
  router.post('/razorpay', async (req, res) => res.json(await payments.initiate(req.user._id, validate(checkout, req.body))));
  router.post('/razorpay/verify', async (req, res) => res.json(await payments.verify(req.user._id, validate(verification, req.body))));
  router.post('/:id/razorpay', async (req, res) => res.json(await payments.resume(validate(objectId, req.params.id), req.user._id)));
}

module.exports = { paymentRoutes };
