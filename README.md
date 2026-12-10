# ShopZen

ShopZen is an India-focused MERN storefront. Customers can browse, search and filter the catalogue; save products; check out with Cash on Delivery or Razorpay; review products; and track orders. The admin dashboard manages categories, products, inventory, customers, fulfilment and paid sales. Recommendations use category, shared tags and price proximity.

## Stack and layout

- **Client:** React, Vite, Tailwind CSS, React Router, Redux Toolkit for shopping state, React Context for sessions, Axios and Lucide.
- **API:** Node.js, Express, Zod, JWT, bcryptjs, Mongoose, Multer and Sharp. Payments use Razorpay Checkout and signed webhooks.
- **Tests:** Jest and Supertest against a MongoDB replica set; Vitest and React Testing Library on the client.

```text
client/                  React workspace, Vite config, storefront and admin
  src/components/        Shared UI, product cards and order views
  src/pages/             Storefront and admin routes
  src/context/, redux/   Session and shopping state
  src/services/, hooks/ API client, payment UI and data synchronization
server/                  Express workspace
  src/config/, models/   Environment, connection and MongoDB schemas
  src/routes/            Public, account, checkout and admin endpoints
  src/services/          Catalogue, cart, orders, payments, recommendations
  src/data/              Development seed and administrator provisioning
  assets/catalog/        Local development product images
  tests/                 API integration tests
```

## Local setup

Use Node.js **22.13+** or **24 LTS** and MongoDB **7 or 8**. MongoDB must be a **replica set** or **sharded cluster** because stock updates and order creation use transactions. A MongoDB Atlas cluster is also supported.

```sh
npm ci
```

For local MongoDB, create an empty data directory and start `mongod` bound to loopback (run in a dedicated terminal):

```sh
mkdir .aura-db
mongod --dbpath .aura-db --replSet rs0 --bind_ip localhost --port 27017
```

In a second terminal, initialize the replica set once using `mongosh`:

```sh
mongosh --host localhost --port 27017 --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
```

On Windows PowerShell, use `Copy-Item server/.env.example server/.env`; on macOS/Linux, use `cp server/.env.example server/.env`. Set `MONGODB_URI` to `mongodb://localhost:27017/aura?replicaSet=rs0` for the setup above, or use an Atlas URI including the database name. Generate a private JWT secret with:

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Put the output in `server/.env` as `JWT_SECRET`. Then run:

```sh
npm run seed
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api`, `/uploads` and `/catalog-media` to Express on port `5000`. To start the two development processes separately, run `npm run dev -w server` and `npm run dev -w client` in different terminals. Use the `localhost` URL above so the origin matches `CLIENT_ORIGIN`.

The seed inserts **115 development products across six categories** with **299 bundled images**. It can run more than once without duplicating products or resetting existing stock. No accounts or passwords are created by default. Product imagery and sample content come from [DummyJSON](https://dummyjson.com/docs/products); the local homepage photograph comes from [Unsplash](https://images.unsplash.com/photo-1600210492486-724fe5c67fb0). Replace the sample merchandise and imagery with your own production catalogue.

### Administrator account

Set `AURA_ADMIN_EMAIL` and `AURA_ADMIN_PASSWORD` in the environment or `server/.env`, then run `npm run admin:create`. Use a unique password of at least 12 characters and no more than 72 bytes. Remove the bootstrap values after the account is created. Log in through the storefront and open **Admin dashboard** from the account menu, or go to `/admin`. For development, `npm run seed` can also create an admin when `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` are set.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Required replica-set or sharded MongoDB connection string. |
| `JWT_SECRET` | Required private signing secret, at least 32 characters. |
| `PORT` | Express port, default `5000`. If changed in development, update the Vite proxy target too. |
| `CLIENT_ORIGIN` | Exact browser origin with scheme and optional port, without a trailing slash. Default `http://localhost:5173`. |
| `NODE_ENV` | Set to `production` for deployment. The example uses development defaults. |
| `COOKIE_SECURE` | Defaults to `true` in production, `false` otherwise. Leave enabled over HTTPS. |
| `TRUST_PROXY` | Trusted reverse-proxy hop count, default `0`. Set `1` only when requests pass through exactly one trusted proxy. |
| `UPLOAD_DIR` | Directory for admin uploads. Default `server/uploads`. Relative values resolve from `server/`. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Optional gateway credentials. Only the public key ID is returned to Checkout. |
| `RAZORPAY_WEBHOOK_SECRET` | Required to receive asynchronous capture and refund updates. Separate from the API key secret. |
| `AURA_ADMIN_EMAIL`, `AURA_ADMIN_PASSWORD` | One-time credentials for `npm run admin:create`. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Optional development-only credentials for `npm run seed`. |
| `MONGOMS_SYSTEM_BINARY`, `AURA_TEST_MONGO_URI` | Optional test-only overrides for the MongoDB binary or replica-set connection. |

### Razorpay test mode

1. In the Razorpay dashboard, switch to **Test Mode**, create API credentials, and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`. Enable automatic payment capture.
2. Configure a webhook at `https://your-public-host/api/webhooks/razorpay` for `payment.captured` and `refund.processed`. Set `RAZORPAY_WEBHOOK_SECRET` to the same value used when creating the webhook. For local webhook testing, forward that path from a public HTTPS endpoint to Express.
3. Restart Express. Put an item in the bag, sign in, choose **Razorpay online payment**, and use a [Razorpay test payment method](https://razorpay.com/docs/payments/payments/test-card-details/). Confirm the order appears as **Confirmed / Paid**. Close the payment window on a second attempt to test resuming from **My orders**.

The server checks the signature against its stored Razorpay order ID, then verifies the captured amount, INR currency and payment ID. Pending online orders reserve stock for 20 minutes. If a capture arrives after a reservation was cancelled, it is recorded against the cancelled order for an administrator to refund in Razorpay. Full refunds are reflected through the signed webhook. COD is available without Razorpay credentials and admins record it as paid after delivery. The automated payment suite uses an injected gateway and does not contact Razorpay.

## REST API

All endpoint paths below start with `/api`. Prices, order totals, and monetary filters are in **integer INR paise**. Authenticated requests use the `aura_session` HTTP-only cookie. JSON errors have a `message` field. Pagination defaults to `page=1&limit=24`.

| Method | Path | Access and purpose |
| --- | --- | --- |
| GET | `/health` | Check API/DB readiness. |
| POST | `/auth/register`, `/auth/login` | Register with `{name,email,password,confirmPassword}` or log in with `{email,password}`. |
| GET / POST | `/auth/me`, `/auth/logout` | Restore the account or revoke and clear the session, respectively. |
| GET | `/categories`, `/products`, `/products/:id` | Browse public categories, filter products, or fetch product details by slug or ID. |
| POST | `/products/:id/reviews` | Sign in and submit `{rating,comment}`. One review per account per product. |
| GET | `/recommendations`, `/recommendations/:productId` | Up to five ranked in-stock products. Home uses a featured item as the starting point. |
| GET / POST / PUT | `/cart` | Read cart, add a quantity, or replace a quantity with `{productId,quantity}`. |
| POST / DELETE | `/cart/merge`, `/cart/:productId` | Merge guest items with `{key,items}` or remove an item, respectively. |
| GET / POST | `/wishlist` | Read the saved products or add `{productId}`. |
| DELETE / POST | `/wishlist/:productId`, `/wishlist/:productId/move` | Remove a saved product or move it to the cart, respectively. |
| POST | `/orders/quote` | Quote the account cart or a Buy now item `{direct:{id,quantity}}`. |
| POST | `/orders` | Place COD order. Body: `{key,quoteId,shippingAddress,direct?}`. |
| GET | `/orders/myorders`, `/orders/:id`, `/orders/payment-options` | List own orders, read an owned order, or check if Razorpay is enabled. |
| POST | `/orders/razorpay`, `/orders/:id/razorpay`, `/orders/razorpay/verify` | Start an online checkout, resume a pending payment, or verify `{id,razorpay_order_id,razorpay_payment_id,razorpay_signature}`. |
| POST | `/webhooks/razorpay` | Accept signed gateway callbacks over the raw request body. |
| GET | `/admin/stats` | Dashboard counts, recent orders and paid sales. |
| GET / POST | `/admin/products`, `/admin/categories` | List or create products and categories. |
| PUT | `/admin/products/:id`, `/admin/categories/:id` | Edit product or category, including visibility and inventory. |
| DELETE | `/admin/products/:id` | Archive a product; order history retains the purchase snapshot. |
| POST | `/admin/uploads` | Multipart `images`: JPEG, PNG, WebP; up to eight 5 MiB files. Returns local WebP paths. |
| GET | `/admin/orders`, `/admin/orders/:id` | Search, filter or inspect orders. |
| PUT | `/admin/orders/:id/status` | Advance fulfilment with `{status}` or record delivered COD with `{paymentStatus:"paid"}`. |
| GET / PATCH | `/admin/customers`, `/admin/customers/:id` | List/search customers and enable or disable an account with `{disabled}`. |

Catalogue query keys: `q`, `category` (slug or ID), `tag`, `minPrice`, `maxPrice`, `rating`, `availability` (`in-stock` or `out-of-stock`), `sort` (`newest`, `price-asc`, `price-desc`, `rating`, `popularity`), `collection` (`trending` or `offers`), `page`, and `limit`. Admin order lists accept `q` (order number, name or email), `status`, `page`, and `limit`. Customer lists accept `q`, `page`, and `limit`.

Checkout keys are UUIDs for retrying the same submission; quotes are server-issued and recomputed before commitment. Shipping fields are `name`, `phone`, `email`, `address`, `city`, `state` and `postalCode`. The server validates Indian mobile numbers and six-digit PIN codes. Delivery is ₹79 on a positive subtotal below ₹1,999 and free on orders at or above ₹1,999.

## Checks and deployment

```sh
npm test              # API and UI suites
npm run test -w server
npm run test -w client
npm run lint
npm run build
npm start             # Express API and built React frontend
```

The API suite starts an isolated MongoDB replica set by default. Its first run may download a MongoDB binary. Set `MONGOMS_SYSTEM_BINARY` to an installed `mongod` executable to reuse it, or `AURA_TEST_MONGO_URI` to a local/test replica set where the suite can create and remove isolated test databases. Never use a production connection for tests.

For deployment, install from the lockfile, build the client, and run Express as one service behind HTTPS. Provide a managed replica-set URI, set `NODE_ENV=production` and `CLIENT_ORIGIN` to the exact public origin, and keep the secure cookie enabled. The server serves `client/dist` and handles browser routes such as `/shop`, `/orders` and `/admin`. Keep `server/assets/catalog` in the deployment if the database uses bundled sample images, and mount persistent storage for `UPLOAD_DIR`; replicas must share that storage. Provision the admin with `npm run admin:create`. Configure gateway secrets and webhooks in the hosting environment and use `/api/health` for readiness checks.

Email OTP verification and password recovery are future enhancements. No newsletter form is shown.
