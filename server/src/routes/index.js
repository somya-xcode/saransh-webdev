const { createAuth } = require('../middleware/auth');
const { authRoutes } = require('./auth');
const { catalogRoutes } = require('./catalog');
const { shoppingRoutes } = require('./shopping');
const { orderRoutes } = require('./orders');
const { adminRoutes } = require('./admin');
const recommendationRoutes = require('./recommendations');

function mountApis(app, config, payments) {
  const auth = createAuth(config);
  app.use('/api/auth', authRoutes(auth));
  app.use('/api/orders', orderRoutes(auth, payments));
  app.use('/api/admin', adminRoutes(auth, config));
  app.use('/api/recommendations', recommendationRoutes);
  app.use('/api', catalogRoutes(auth));
  app.use('/api', shoppingRoutes(auth));
}

module.exports = mountApis;
