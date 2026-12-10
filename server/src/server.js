const mongoose = require('mongoose');
const { readConfig } = require('./config/env');
const { connectDatabase } = require('./config/db');
const { createApp } = require('./app');

async function start() {
  const config = readConfig();
  await connectDatabase(config.mongoUri);
  const app = createApp(config);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const server = app.listen(config.port, () => console.log(`ShopZen listening on port ${config.port}`));
  const expiryWorker = setInterval(() => {
    app.locals.payments.expireReservations().catch((error) => console.error('Reservation cleanup failed:', error.name));
  }, 60_000);
  expiryWorker.unref();
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      clearInterval(expiryWorker);
      server.close(async () => { await mongoose.disconnect(); });
    });
  }
}

start().catch(async (error) => {
  console.error('ShopZen failed to start:', error.message);
  await mongoose.disconnect();
  process.exitCode = 1;
});
