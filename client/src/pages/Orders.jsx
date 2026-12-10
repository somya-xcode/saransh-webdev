import { useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { OrderCards, OrderView } from '../components/OrderView.jsx'
import { Empty, ErrorMessage, Heading, Resource } from '../components/ui.jsx'
import { useResource } from '../hooks/useResource.js'
import { useShopping } from '../hooks/useShopping.js'
import { api, get, messageOf } from '../services/api.js'
import { payWithRazorpay } from '../services/razorpay.js'

export function Orders() {
  const [params, setParams] = useSearchParams()
  const page = params.get('page') || '1'
  const state = useResource((signal) => get('/orders/myorders', { params: { page }, signal }), page)
  return <><Heading eyebrow="Your ShopZen" title="My orders">Follow your deliveries and revisit previous orders.</Heading><Resource state={state}>{({ orders, pages, page: current }) => orders.length ? <><OrderCards orders={orders} />{pages > 1 && <nav aria-label="Order pages" className="mt-5 flex items-center gap-3"><button className="btn btn-light" disabled={current === 1} onClick={() => setParams({ page: current - 1 })}>Previous</button><span>{current} of {pages}</span><button className="btn btn-light" disabled={current >= pages} onClick={() => setParams({ page: current + 1 })}>Next</button></nav>}</> : <Empty title="No orders yet" link="/shop" action="Explore the collection" />}</Resource></>
}

export function OrderDetails() {
  const { id } = useParams()
  const location = useLocation()
  const [status, setStatus] = useState({ error: location.state?.paymentError })
  const { refreshCart } = useShopping()
  const placed = location.state?.placed || status.placed
  const state = useResource((signal) => get(`/orders/${encodeURIComponent(id)}`, { signal }), id)
  async function resume() {
    setStatus({ busy: true })
    try {
      const result = await payWithRazorpay(() => api.post(`/orders/${id}/razorpay`))
      if (result.error) throw result.error
      setStatus({ placed: result.order.orderStatus === 'confirmed' })
      state.reload()
      await refreshCart()
    } catch (error) { setStatus({ error: messageOf(error) }); state.reload() }
  }
  return <><Link className="text-link mb-4 inline-block text-sm" to="/orders">Back to my orders</Link><Heading eyebrow={placed ? 'Thank you for shopping with ShopZen' : 'Order tracking'} title={placed ? 'Order placed' : `Order #${id.slice(-8).toUpperCase()}`} />
    <ErrorMessage error={status.error} />
    <Resource state={state}>{(order) => <OrderView order={order}>{order.paymentMethod === 'razorpay' && order.orderStatus === 'pending' && <section className="panel"><p className="mb-3 text-sm text-muted">If you have already paid, refresh the order to check for confirmation.</p><div className="flex flex-wrap gap-2"><button className="btn" onClick={resume} disabled={status.busy}>Resume payment</button><button className="btn btn-light" onClick={state.reload} disabled={status.busy}>Refresh status</button></div></section>}{order.paymentMethod === 'razorpay' && order.orderStatus === 'cancelled' && order.paymentStatus === 'paid' && <section className="panel text-sm">Razorpay captured your payment after this order was cancelled. The store needs to process a refund.</section>}</OrderView>}</Resource></>
}
