import { Link } from 'react-router-dom'
import { Summary } from './Summary.jsx'
import { Photo } from './ui.jsx'
import { dateLabel, money, statusLabel } from '../utils/format.js'

export function OrderLines({ items }) {
  return <div className="divide-y divide-line">{items.map((item) => <div className="flex items-center gap-3 py-3 first:pt-0 last:pb-0" key={item.product}><Photo src={item.image} alt="" className="size-14 shrink-0 rounded bg-[#eeeee7] object-contain" /><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{item.name}</p><p className="text-xs text-muted">Quantity: {item.quantity}</p></div><strong className="shrink-0 text-sm">{money(item.price * item.quantity)}</strong></div>)}</div>
}

export function OrderCards({ orders, admin = false }) {
  return <div className="grid gap-3">{orders.map((order) => <Link className="panel flex flex-wrap items-center justify-between gap-3 hover:border-pine" to={`${admin ? '/admin' : ''}/orders/${order._id}`} key={order._id}><div><strong>Order #{order._id.slice(-8).toUpperCase()}</strong><p className="text-sm text-muted">{dateLabel(order.createdAt)}{admin && ` · ${order.shippingAddress.name}`}</p></div><div className="flex items-center gap-2"><span className="pill">{statusLabel(order.orderStatus)}</span><strong>{money(order.totalAmount)}</strong></div></Link>)}</div>
}

export function OrderView({ order, children }) {
  const address = order.shippingAddress
  return <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
    <div className="grid gap-4"><section className="panel"><h2 className="mb-4 text-lg font-semibold">Items ordered</h2><OrderLines items={order.items} /></section>
      <section className="panel"><h2 className="mb-4 text-lg font-semibold">Order timeline</h2><ol className="grid gap-2">{order.history.map((entry, index) => <li key={`${entry.status}-${index}`} className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[#a4b494] pl-3 text-sm"><strong>{statusLabel(entry.status)}</strong><time dateTime={entry.at} className="text-muted">{dateLabel(entry.at)}</time></li>)}</ol></section>
    </div>
    <div className="grid gap-4"><Summary totals={order}><p className="mt-4 text-sm"><strong>{order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Razorpay'}:</strong> {statusLabel(order.paymentStatus)}</p></Summary><section className="panel text-sm"><h2 className="mb-2 text-lg font-semibold">Delivery address</h2><p className="font-semibold">{address.name}</p><p>{address.address}</p><p>{address.city}, {address.state} {address.postalCode}</p><p className="mt-2 text-muted">{address.email} · {address.phone}</p></section>{children}</div>
  </div>
}
