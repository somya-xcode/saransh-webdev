import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { SessionProvider } from './context/Session.jsx'
import { Layout } from './components/Layout.jsx'
import { Empty } from './components/ui.jsx'
import Home from './pages/Home.jsx'
import Shop from './pages/Shop.jsx'
import Product from './pages/Product.jsx'
import Auth from './pages/Auth.jsx'
import { ShoppingSync } from './hooks/useShopping.js'
import { Protected } from './components/Protected.jsx'
import { Cart, Wishlist } from './pages/Shopping.jsx'
import Checkout from './pages/Checkout.jsx'
import { OrderDetails, Orders } from './pages/Orders.jsx'
import { AdminLayout, Dashboard } from './pages/admin/Admin.jsx'
import { AdminCategories, AdminProducts } from './pages/admin/Catalog.jsx'
import { AdminCustomers, AdminOrderDetails, AdminOrders } from './pages/admin/Operations.jsx'

export default function App() {
  return <BrowserRouter><SessionProvider><ShoppingSync /><Routes>
    <Route element={<Layout />}>
      <Route index element={<Home />} />
      <Route path="shop" element={<Shop />} />
      <Route path="product/:id" element={<Product />} />
      <Route path="login" element={<Auth key="login" />} />
      <Route path="register" element={<Auth key="register" signup />} />
      <Route path="cart" element={<Cart />} />
      <Route element={<Protected />}>
        <Route path="wishlist" element={<Wishlist />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetails />} />
      </Route>
      <Route element={<Protected admin />}>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="categories" element={<AdminCategories />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="orders/:id" element={<AdminOrderDetails />} />
          <Route path="customers" element={<AdminCustomers />} />
        </Route>
      </Route>
      <Route path="*" element={<Empty title="Page not found" link="/" action="Back to ShopZen" />} />
    </Route>
  </Routes></SessionProvider></BrowserRouter>
}
