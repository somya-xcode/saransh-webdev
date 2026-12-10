import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'
import { createShopStore } from './redux/shop.js'
import { api, get } from './services/api.js'

vi.mock('./services/api.js', () => ({
  api: Object.assign(vi.fn(), { post: vi.fn(), delete: vi.fn() }),
  get: vi.fn(), messageOf: (error) => error.message,
}))

const customer = { _id: '701111111111111111111111', name: 'Meera Singh', email: 'meera@example.test', role: 'customer' }
const category = { _id: '703333333333333333333333', name: 'Home', slug: 'home' }
const product = { _id: '702222222222222222222222', slug: 'oak-bowl', category, name: 'Oak bowl', description: 'An oak bowl finished by hand.',
  price: 120000, compareAtPrice: 150000, images: ['/oak.webp', '/oak-side.webp'], stock: 5, rating: 4, numReviews: 1, tags: ['oak'],
  reviews: [{ _id: 'review', name: 'Tara', rating: 4, comment: 'A lovely finish.' }] }
const quote = { quoteId: '1'.repeat(64), items: [{ product: product._id, name: product.name, image: product.images[0], quantity: 1, price: 120000 }], subtotal: 120000, deliveryFee: 7900, totalAmount: 127900 }
const shippingAddress = { name: customer.name, email: customer.email, phone: '9876543210', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', address: '101 Sailor Road' }
const order = { ...quote, _id: '701010101010101010101010', paymentMethod: 'cod', paymentStatus: 'pending', orderStatus: 'confirmed', shippingAddress,
  history: [{ status: 'confirmed', at: '2026-01-01T12:00:00Z' }] }
let signedIn, saved, items

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  signedIn = false
  saved = []
  items = []
  get.mockImplementation(async (path, config) => {
    if (path === '/auth/me') {
      if (signedIn) return customer
      throw Object.assign(new Error('Please sign in'), { response: { status: 401 } })
    }
    if (path === '/categories') return [category]
    if (path.startsWith('/recommendations')) return []
    if (path.startsWith('/products?') || path === '/products') {
      const query = new URLSearchParams(path.split('?')[1])
      const products = query.get('q') === 'missing' || config?.params?.exclude ? [] : [product]
      return { products, total: products.length, page: 1, pages: products.length }
    }
    if (path === '/products/oak-bowl') return product
    if (path === '/cart') return { items }
    if (path === '/wishlist') return { products: saved }
    if (path === '/orders/payment-options') return { razorpay: false }
    if (path === `/orders/${order._id}`) return order
    throw new Error(`Unexpected GET ${path}`)
  })
  api.post.mockImplementation(async (path) => {
    if (path === '/auth/login' || path === '/auth/register') return { data: customer }
    if (path === '/orders/quote') return { data: quote }
    if (path === '/orders') { items = []; return { data: order } }
    if (path === `/wishlist/${product._id}/move`) { saved = []; items = [{ product, quantity: 1 }]; return { data: { cart: { items }, wishlist: { products: saved } } } }
    throw new Error(`Unexpected POST ${path}`)
  })
})
afterEach(cleanup)

function open(path) {
  window.history.replaceState(null, '', path)
  render(<Provider store={createShopStore()}><App /></Provider>)
  return userEvent.setup()
}

describe('ShopZen storefront', () => {
  it('shows login errors and signs in with valid credentials', async () => {
    const user = open('/login')
    api.post.mockRejectedValueOnce(new Error('Email or password is incorrect.'))
    await user.type(await screen.findByLabelText('Email address'), customer.email)
    await user.type(screen.getByLabelText('Password'), 'safe-password')
    const form = within(screen.getByLabelText('Password').closest('form'))
    await user.click(form.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.')
    await user.click(form.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: /Good things/ })).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/auth/login', { email: customer.email, password: 'safe-password' })
  })

  it('validates matching passwords and creates an account', async () => {
    const user = open('/register')
    expect(await screen.findByRole('heading', { name: 'Join ShopZen' })).toBeInTheDocument()
    await user.type(await screen.findByLabelText('Full name'), customer.name)
    await user.type(screen.getByLabelText('Email address'), customer.email)
    await user.type(screen.getByLabelText('Password', { exact: true }), 'safe-password')
    const confirm = screen.getByLabelText('Confirm password')
    await user.type(confirm, 'other-password')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords must match.')
    expect(api.post).not.toHaveBeenCalled()
    await user.clear(confirm)
    await user.type(confirm, 'safe-password')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/auth/register', { name: customer.name, email: customer.email, password: 'safe-password', confirmPassword: 'safe-password' }))
    expect(await screen.findByRole('heading', { name: /Good things/ })).toBeInTheDocument()
  })

  it('renders a catalogue, forwards filters and shows empty search results', async () => {
    const user = open('/shop')
    expect(await screen.findByRole('link', { name: 'Oak bowl' })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Category'), 'home')
    await user.type(screen.getByLabelText('Maximum price (₹)'), '1500')
    await user.click(screen.getByRole('button', { name: 'Apply filters' }))
    await waitFor(() => expect(get).toHaveBeenCalledWith('/products?category=home&maxPrice=150000', expect.anything()))
    await user.type(screen.getByRole('textbox', { name: 'Search products' }), 'missing')
    await user.click(screen.getByRole('button', { name: 'Submit search' }))
    expect(await screen.findByRole('heading', { name: 'No products found' })).toBeInTheDocument()
  })

  it('shows product details, switches gallery images and adds the selected quantity', async () => {
    const user = open('/product/oak-bowl')
    expect(await screen.findByRole('heading', { name: 'Oak bowl' })).toBeInTheDocument()
    expect(screen.getByText('A lovely finish.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'View image 2' }))
    expect(screen.getByRole('img', { name: 'Oak bowl, view 2' })).toHaveAttribute('src', '/oak-side.webp')
    await user.selectOptions(screen.getByLabelText('Quantity'), '2')
    await user.click(screen.getByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByRole('link', { name: 'Bag, 2 items' })).toBeInTheDocument()
  })

  it('updates quantity and totals in the guest bag and removes the last item', async () => {
    localStorage.setItem('aura:guest-bag:v1', JSON.stringify({ key: 'guest-test', items: [{ product, quantity: 1 }] }))
    const user = open('/cart')
    expect(await screen.findByText('₹1,279')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Increase Oak bowl quantity' }))
    expect(screen.getAllByText('₹2,400').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Bag, 2 items' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove Oak bowl' }))
    expect(await screen.findByRole('heading', { name: 'Your bag is empty' })).toBeInTheDocument()
  })

  it('moves an authenticated wishlist product to the bag', async () => {
    signedIn = true
    saved = [product]
    const user = open('/wishlist')
    await user.click(await screen.findByRole('button', { name: 'Move to bag' }))
    expect(await screen.findByRole('heading', { name: 'No saved products yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bag, 1 item' })).toBeInTheDocument()
  })

  it('submits a COD checkout using a server quote and shows confirmation', async () => {
    signedIn = true
    items = [{ product, quantity: 1 }]
    const user = open('/checkout')
    expect(await screen.findByText('₹1,279')).toBeInTheDocument()
    expect(await screen.findByRole('radio', { name: 'Razorpay online payment' })).toBeDisabled()
    for (const [label, value] of [['Mobile number', shippingAddress.phone], ['Street address', shippingAddress.address], ['City', shippingAddress.city], ['State', shippingAddress.state], ['PIN code', shippingAddress.postalCode]]) {
      await user.type(screen.getByLabelText(label), value)
    }
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    expect(await screen.findByRole('heading', { name: 'Order placed' })).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/orders', expect.objectContaining({ quoteId: quote.quoteId, key: expect.any(String), shippingAddress: expect.objectContaining(shippingAddress) }))
  })

  it('redirects signed-out customers and restricts admin routes for regular accounts', async () => {
    open('/orders')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    cleanup()
    signedIn = true
    open('/admin')
    expect(await screen.findByRole('heading', { name: 'Access restricted' })).toBeInTheDocument()
    expect(get.mock.calls.some(([path]) => path === '/admin/stats')).toBe(false)
  })
})
