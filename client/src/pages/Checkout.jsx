import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { OrderLines } from '../components/OrderView.jsx'
import { Summary } from '../components/Summary.jsx'
import { Empty, ErrorMessage, Field, Heading, Loading, Resource } from '../components/ui.jsx'
import { useSession } from '../context/sessionContext.js'
import { useResource } from '../hooks/useResource.js'
import { useShopping } from '../hooks/useShopping.js'
import { api, get, messageOf } from '../services/api.js'
import { payWithRazorpay } from '../services/razorpay.js'

function CheckoutForm({ quote, direct, refresh, online }) {
  const { user, notify } = useSession()
  const { refreshCart } = useShopping()
  const navigate = useNavigate()
  const [status, setStatus] = useState({})
  const [paymentMethod, setPaymentMethod] = useState('cod')
  const pendingKey = useRef(null)

  async function submit(event) {
    event.preventDefault()
    if (status.busy) return
    const shippingAddress = Object.fromEntries(new FormData(event.currentTarget))
    pendingKey.current ||= crypto.randomUUID()
    setStatus({ busy: true })
    try {
      const input = { direct, key: pendingKey.current, quoteId: quote.quoteId, shippingAddress }
      let order
      if (paymentMethod === 'razorpay') {
        const result = await payWithRazorpay(() => api.post('/orders/razorpay', input))
        if (result.error) {
          navigate(`/orders/${result.orderId}`, { state: { paymentError: messageOf(result.error) }, replace: true })
          return
        }
        order = result.order
      } else ({ data: order } = await api.post('/orders', input))
      refreshCart().catch((error) => notify(`Order saved. Bag refresh failed: ${messageOf(error)}`, true))
      navigate(`/orders/${order._id}`, { state: { placed: order.orderStatus === 'confirmed' }, replace: true })
    } catch (error) { setStatus({ error: messageOf(error), stale: error.response?.status === 409 }) }
  }

  return <form onSubmit={submit} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
    <div className="grid gap-4"><section className="panel"><h2 className="mb-4 text-lg font-semibold">Delivery information</h2><div className="grid gap-4 sm:grid-cols-2">
      <Field id="name" label="Full name" autoComplete="shipping name" defaultValue={user.name} minLength={2} maxLength={100} required />
      <Field id="phone" label="Mobile number" type="tel" autoComplete="shipping tel" placeholder="10-digit Indian mobile number" pattern={'(?:\\+91[ \\-]?)?[6-9][0-9]{9}'} required />
      <div className="sm:col-span-2"><Field id="email" label="Email address" type="email" autoComplete="email" defaultValue={user.email} maxLength={254} required /></div>
      <div className="sm:col-span-2"><Field id="address" label="Street address" autoComplete="shipping street-address" placeholder="House, street and locality" minLength={8} maxLength={300} required /></div>
      <Field id="city" label="City" autoComplete="shipping address-level2" minLength={2} maxLength={80} required />
      <Field id="state" label="State" autoComplete="shipping address-level1" minLength={2} maxLength={80} required />
      <Field id="postalCode" label="PIN code" autoComplete="shipping postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} required />
    </div></section><fieldset className="panel"><legend className="px-1 text-lg font-semibold">Payment method</legend><label className="flex items-center gap-2 py-2 text-sm"><input type="radio" name="paymentMethod" checked={paymentMethod === 'cod'} onChange={() => { setPaymentMethod('cod'); pendingKey.current = null }} disabled={status.busy} /> Cash on Delivery</label><label className="flex items-center gap-2 py-2 text-sm"><input type="radio" name="paymentMethod" checked={paymentMethod === 'razorpay'} onChange={() => { setPaymentMethod('razorpay'); pendingKey.current = null }} disabled={!online || status.busy} /> Razorpay online payment</label>{!online && <p className="text-xs text-muted">Online payment is currently unavailable.</p>}</fieldset></div>
    <div className="grid gap-4"><section className="panel"><h2 className="mb-4 text-lg font-semibold">Your items</h2><OrderLines items={quote.items} /></section><Summary totals={quote}><ErrorMessage error={status.error} retry={status.stale ? refresh : undefined} /><button className="btn mt-5 w-full" disabled={status.busy || status.stale}>{status.busy ? 'Please wait…' : paymentMethod === 'razorpay' ? 'Pay now' : 'Place order'}</button></Summary></div>
  </form>
}

export default function Checkout() {
  const direct = useLocation().state?.direct
  const { items, loading, error, retry } = useShopping()
  const waitForCart = !direct && loading
  const cartKey = direct ? null : items.map(({ product, quantity }) => [product._id, quantity, product.price])
  const quote = useResource((signal) => waitForCart || !direct && (error || !items.length) ? null : api.post('/orders/quote', { direct }, { signal }).then(({ data }) => data), JSON.stringify([direct, waitForCart, cartKey, direct ? null : error]))
  const options = useResource((signal) => get('/orders/payment-options', { signal }), 'payment-options')
  return <><Heading eyebrow="One last step" title="Checkout">Enter your delivery and payment information.</Heading>
    {waitForCart ? <Loading /> : !direct && error ? <ErrorMessage error={error} retry={retry} /> : <Resource state={quote}>{(data) => data ? <CheckoutForm key={data.quoteId} quote={data} direct={direct} refresh={quote.reload} online={options.data?.razorpay} /> : <Empty title="Your bag is empty" link="/orders" action="View my orders" />}</Resource>}
    <Link className="text-link mt-5 inline-block text-sm" to="/cart">Back to bag</Link>
  </>
}
