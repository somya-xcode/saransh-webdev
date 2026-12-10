const { randomUUID, createHmac } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { createApp } = require('../src/app');
const { connectDatabase } = require('../src/config/db');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Category = require('../src/models/Category');
const { Order } = require('../src/models/Order');

jest.setTimeout(120_000);

const password = 'Development password 431!';
const settings = {
  clientOrigin: 'http://localhost:5173', jwtSecret: 'integration test jwt secret more than 32 characters', secureCookie: false,
  catalogDir: path.resolve(__dirname, '../assets/catalog'),
};
const gatewaySettings = { keyId: 'rzp_test_aura', keySecret: 'integration-payment-secret', webhookSecret: 'integration-webhook-secret' };
const shippingAddress = { name: 'Meera Singh', phone: '9876543210', email: 'meera@example.test', address: '101 Sailor Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001' };
const mac = (key, body) => createHmac('sha256', key).update(body).digest('hex');
let replica, app, agent, admin, uploadDir, category, first, second;

async function register(browser, email = `customer-${randomUUID()}@example.test`) {
  return browser.post('/api/auth/register').send({ name: 'Meera Singh', email, password, confirmPassword: password }).expect(201);
}

async function quote(browser, direct) {
  return (await browser.post('/api/orders/quote').send({ direct }).expect(200)).body;
}

beforeAll(async () => {
  if (!process.env.AURA_TEST_MONGO_URI) replica = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  const uri = new URL(process.env.AURA_TEST_MONGO_URI || replica.getUri());
  uri.pathname = `/aura_test_${randomUUID().replaceAll('-', '')}`;
  await connectDatabase(uri.toString());
  uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aura-test-uploads-'));
  settings.uploadDir = uploadDir;
  app = createApp(settings);
  agent = request(app);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  category = await Category.create({ name: 'Home', slug: 'home' });
  [first, second] = await Product.create([
    { name: 'Oak bowl', slug: 'oak-bowl', stock: 10, price: 120000, compareAtPrice: 140000, tags: ['oak', 'kitchen'], featured: true },
    { name: 'Oak tray', slug: 'oak-tray', stock: 14, price: 200000, tags: ['oak', 'kitchen'] },
    { name: 'Steel shelf', slug: 'steel-shelf', stock: 15, price: 800000, tags: ['steel'] },
  ].map((item) => ({ ...item, description: 'Hand-finished useful everyday piece.', images: ['/catalog-media/sample.webp'], category: category._id })));
  const owner = await User.create({ name: 'Store Admin', email: 'admin@example.test', password: await bcrypt.hash(password, 4), role: 'admin' });
  admin = request.agent(app);
  await admin.post('/api/auth/login').send({ email: owner.email, password }).expect(200);
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1 && mongoose.connection.name.startsWith('aura_test_')) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await replica?.stop();
  if (uploadDir) await fs.rm(uploadDir, { recursive: true, force: true });
});

test('registers with a secure cookie, validates input, hashes the password, restores and revokes sessions', async () => {
  const browser = request.agent(app);
  const email = 'registration@example.test';
  await browser.post('/api/auth/register').send({ name: 'Meera', email, password, confirmPassword: 'Mismatch' }).expect(400);
  const result = await register(browser, email);
  const cookie = result.headers['set-cookie'][0];
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('SameSite=Lax');
  expect(result.body).toMatchObject({ email, role: 'customer' });
  expect(result.body.password).toBeUndefined();
  const stored = await User.findById(result.body._id).select('+password');
  expect(stored.password).not.toBe(password);
  expect(await bcrypt.compare(password, stored.password)).toBe(true);
  await browser.get('/api/auth/me').expect(200);
  await browser.post('/api/auth/register').send({ name: 'Meera', email, password, confirmPassword: password }).expect(409);
  await browser.post('/api/auth/logout').expect(204);
  await agent.get('/api/auth/me').set('Cookie', cookie.split(';')[0]).expect(401);
  await browser.post('/api/auth/login').send({ email, password: 'wrong' }).expect(401);
  await browser.post('/api/auth/login').send({ email, password }).expect(200);
  const expired = jwt.sign({ version: 1 }, settings.jwtSecret, { subject: result.body._id, issuer: 'aura', audience: 'aura-store', expiresIn: -1 });
  await agent.get('/api/auth/me').set('Cookie', `aura_session=${expired}`).expect(401);
});

test('denies unauthenticated and non-admin callers and rejects cross-origin writes', async () => {
  const browser = request.agent(app);
  await register(browser);
  await agent.get('/api/cart').expect(401);
  await agent.get('/api/admin/stats').expect(401);
  await browser.get('/api/admin/stats').expect(403);
  await browser.post('/api/cart').set('Origin', 'https://example.test').send({ productId: first.id, quantity: 1 }).expect(403);
  await admin.get('/api/admin/stats').expect(200);
});

test('supports catalog filters, details, recommendations and validated reviews', async () => {
  const browser = request.agent(app);
  await register(browser);
  const all = await agent.get('/api/products?q=oak&category=home&availability=in-stock&sort=price-desc').expect(200);
  expect(all.body.products.map(({ slug }) => slug)).toEqual(['oak-tray', 'oak-bowl']);
  const price = await agent.get('/api/products?minPrice=100000&maxPrice=130000').expect(200);
  expect(price.body.products.map(({ slug }) => slug)).toEqual(['oak-bowl']);
  await agent.get('/api/products/oak-bowl').expect(200);
  await agent.get('/api/products/missing').expect(404);
  await agent.post('/api/products/oak-bowl/reviews').send({ rating: 4, comment: 'Lovely oak finish.' }).expect(401);
  await browser.post('/api/products/oak-bowl/reviews').send({ rating: 9, comment: 'Lovely oak finish.' }).expect(400);
  const submitted = await browser.post('/api/products/oak-bowl/reviews').send({ rating: 4, comment: 'Lovely oak finish.' }).expect(201);
  expect(submitted.body).toMatchObject({ rating: 4, numReviews: 1 });
  expect(submitted.body.reviews[0].user).toBeUndefined();
  await browser.post('/api/products/oak-bowl/reviews').send({ rating: 5, comment: 'Another review.' }).expect(409);
  const { body } = await agent.get(`/api/recommendations/${first.id}`).expect(200);
  expect(body[0]._id).toBe(second.id);
  expect(body.every((row) => row._id !== first.id)).toBe(true);
});

test('merges a guest cart idempotently, changes quantity, moves wishlist items atomically and removes items', async () => {
  const browser = request.agent(app);
  await register(browser);
  const line = { productId: first.id, quantity: 2 };
  await browser.post('/api/cart').send(line).expect(200);
  const merged = { key: randomUUID(), items: [line] };
  await browser.post('/api/cart/merge').send(merged).expect(200);
  const secondMerge = await browser.post('/api/cart/merge').send(merged).expect(200);
  expect(secondMerge.body.items.map(({ quantity }) => quantity)).toEqual([4]);
  await browser.put('/api/cart').send({ ...line, quantity: 99 }).expect(409);
  await browser.put('/api/cart').send({ ...line, quantity: 1 }).expect(200);
  await browser.post('/api/wishlist').send({ productId: second.id }).expect(200);
  await browser.post('/api/wishlist').send({ productId: second.id }).expect(200);
  expect((await browser.get('/api/wishlist').expect(200)).body.products).toHaveLength(1);
  const moved = await browser.post(`/api/wishlist/${second.id}/move`).expect(200);
  expect(moved.body.wishlist.products).toEqual([]);
  expect(moved.body.cart.items).toHaveLength(2);
  await browser.delete(`/api/cart/${first.id}`).expect(200);
  expect((await browser.get('/api/cart').expect(200)).body.items).toHaveLength(1);
});

test('places an idempotent COD order without gateway keys and rejects stale quotes and unauthorized access', async () => {
  const browser = request.agent(app);
  const other = request.agent(app);
  await register(browser);
  await register(other);
  await browser.post('/api/cart').send({ productId: first.id, quantity: 2 }).expect(200);
  const snapshot = await quote(browser);
  const input = { quoteId: snapshot.quoteId, key: randomUUID(), shippingAddress, totalAmount: 1 };
  await browser.post('/api/orders').send({ ...input, quoteId: '0'.repeat(64) }).expect(409);
  const before = await Product.findById(first.id);
  const order = (await browser.post('/api/orders').send(input).expect(201)).body;
  expect(order).toMatchObject({ totalAmount: 240000, paymentStatus: 'pending', orderStatus: 'confirmed' });
  const retry = (await browser.post('/api/orders').send(input).expect(200)).body;
  expect(retry._id).toBe(order._id);
  expect((await browser.get('/api/cart').expect(200)).body.items).toEqual([]);
  expect((await Product.findById(first.id)).stock).toBe(before.stock - 2);
  await other.get(`/api/orders/${order._id}`).expect(404);
  expect((await browser.get('/api/orders/myorders').expect(200)).body.total).toBe(1);
  await admin.put(`/api/admin/orders/${order._id}/status`).send({ status: 'delivered' }).expect(409);
  await admin.put(`/api/admin/orders/${order._id}/status`).send({ paymentStatus: 'paid' }).expect(409);
  for (const status of ['processing', 'shipped', 'delivered']) await admin.put(`/api/admin/orders/${order._id}/status`).send({ status }).expect(200);
  await admin.put(`/api/admin/orders/${order._id}/status`).send({ paymentStatus: 'paid' }).expect(200);
  expect((await admin.get('/api/admin/stats').expect(200)).body.totalSales).toBe(240000);
  await browser.get('/api/orders/payment-options').expect(200, { razorpay: false });
});

test('prevents two concurrent orders from overselling a product', async () => {
  const product = await Product.create({ slug: 'last-item', name: 'Last item', description: 'Only one item exists.', price: 9900, stock: 1, images: ['/catalog-media/sample.webp'], category: category._id });
  const browsers = [request.agent(app), request.agent(app)];
  for (const browser of browsers) await register(browser);
  const direct = { id: product.id, quantity: 1 };
  const quotes = await Promise.all(browsers.map((browser) => quote(browser, direct)));
  const responses = await Promise.all(browsers.map((browser, index) => browser.post('/api/orders').send({ direct, quoteId: quotes[index].quoteId, key: randomUUID(), shippingAddress })));
  expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect((await Product.findById(product.id)).stock).toBe(0);
});

test('checks Razorpay signature, ownership, currency/amount and capture status before settling once', async () => {
  let payment;
  let sequence = 0;
  const gateway = { orders: { create: jest.fn(async (data) => ({ ...data, id: `order_TEST${++sequence}` })) }, payments: { fetch: jest.fn(async () => payment) } };
  const onlineApp = createApp({ ...settings, razorpay: gatewaySettings }, gateway);
  const browser = request.agent(onlineApp);
  const outsider = request.agent(onlineApp);
  await register(browser);
  await register(outsider);
  const direct = { id: second.id, quantity: 1 };
  const snapshot = await quote(browser, direct);
  const input = { quoteId: snapshot.quoteId, key: randomUUID(), shippingAddress, direct };
  const before = await Product.findById(second.id);
  const { body: online } = await browser.post('/api/orders/razorpay').send(input).expect(200);
  expect(online).toMatchObject({ keyId: gatewaySettings.keyId, amount: snapshot.totalAmount, currency: 'INR' });
  expect(Object.values(online)).not.toContain(gatewaySettings.keySecret);
  await browser.post('/api/orders/razorpay').send(input).expect(200);
  expect(gateway.orders.create).toHaveBeenCalledTimes(1);
  const payload = { id: online.id, razorpay_order_id: online.gatewayOrderId, razorpay_payment_id: 'pay_TEST1' };
  await browser.post('/api/orders/razorpay/verify').send({ ...payload, razorpay_signature: '0'.repeat(64) }).expect(400);
  expect(gateway.payments.fetch).not.toHaveBeenCalled();
  payload.razorpay_signature = mac(gatewaySettings.keySecret, `${online.gatewayOrderId}|pay_TEST1`);
  await outsider.post('/api/orders/razorpay/verify').send(payload).expect(404);
  payment = { id: 'pay_TEST1', order_id: online.gatewayOrderId, amount: 1, currency: 'INR', status: 'captured' };
  await browser.post('/api/orders/razorpay/verify').send(payload).expect(400);
  payment.amount = online.amount;
  payment.status = 'authorized';
  await browser.post('/api/orders/razorpay/verify').send(payload).expect(409);
  payment.status = 'captured';
  const webhook = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: payment } } });
  await request(onlineApp).post('/api/webhooks/razorpay').type('json').set('x-razorpay-signature', '0'.repeat(64)).send(webhook).expect(400);
  const verified = (await browser.post('/api/orders/razorpay/verify').send(payload).expect(200)).body;
  expect(verified).toMatchObject({ paymentStatus: 'paid', orderStatus: 'confirmed' });
  await request(onlineApp).post('/api/webhooks/razorpay').type('json').set('x-razorpay-signature', mac(gatewaySettings.webhookSecret, webhook)).send(webhook).expect(204);
  const after = await Product.findById(second.id);
  expect(after.stock).toBe(before.stock - 1);
  expect(after.sold).toBe(before.sold + 1);

  const webhookOrder = (await browser.post('/api/orders/razorpay').send({ ...input, key: randomUUID() }).expect(200)).body;
  payment = { ...payment, id: 'pay_TEST2', order_id: webhookOrder.gatewayOrderId };
  const captured = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: payment } } });
  await request(onlineApp).post('/api/webhooks/razorpay').type('json').set('x-razorpay-signature', mac(gatewaySettings.webhookSecret, captured)).send(captured).expect(204);
  expect((await browser.get(`/api/orders/${webhookOrder.id}`).expect(200)).body).toMatchObject({ orderStatus: 'confirmed', paymentStatus: 'paid' });
  payment = { ...payment, status: 'refunded', amount_refunded: payment.amount };
  const refund = JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { payment_id: payment.id } } } });
  await request(onlineApp).post('/api/webhooks/razorpay').type('json').set('x-razorpay-signature', mac(gatewaySettings.webhookSecret, refund)).send(refund).expect(204);
  expect((await browser.get(`/api/orders/${webhookOrder.id}`).expect(200)).body.paymentStatus).toBe('refunded');

  const another = (await browser.post('/api/orders/razorpay').send({ ...input, key: randomUUID() }).expect(200)).body;
  await Order.updateOne({ _id: another.id }, { reservationExpiresAt: new Date(Date.now() - 1000) });
  await onlineApp.locals.payments.expireReservations();
  expect((await browser.get(`/api/orders/${another.id}`).expect(200)).body).toMatchObject({ orderStatus: 'cancelled', paymentStatus: 'failed' });
  expect((await Product.findById(second.id)).stock).toBe(after.stock - 1);
});

test('allows restricted image upload and product/customer management only for administrators', async () => {
  await admin.post('/api/admin/uploads').attach('images', Buffer.from('invalid'), { filename: 'bad.png', contentType: 'image/png' }).expect(400);
  const png = await sharp({ create: { width: 12, height: 12, channels: 3, background: 'red' } }).png().toBuffer();
  const result = await admin.post('/api/admin/uploads').attach('images', png, 'product.png').expect(201);
  await agent.get(result.body.images[0]).expect(200).expect('Content-Type', /webp/);
  const row = { name: 'Test desk', slug: 'test-desk', stock: 3, price: 99900, description: 'A small work desk for testing.', category: category.id, images: result.body.images };
  const created = (await admin.post('/api/admin/products').send(row).expect(201)).body;
  await admin.put(`/api/admin/products/${created._id}`).send({ ...row, stock: 8 }).expect(200);
  await admin.delete(`/api/admin/products/${created._id}`).expect(204);
  await agent.get('/api/products/test-desk').expect(404);
  const browser = request.agent(app);
  const account = (await register(browser)).body;
  const { body } = await admin.get(`/api/admin/customers?q=${encodeURIComponent(account.email)}`).expect(200);
  expect(body.items[0]).not.toHaveProperty('password');
  await admin.patch(`/api/admin/customers/${account._id}`).send({ disabled: true }).expect(200);
  await browser.get('/api/auth/me').expect(401);
});
