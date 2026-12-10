import { Link, useParams } from 'react-router-dom'
import { OrderCards, OrderView } from '../../components/OrderView.jsx'
import { Empty, Heading, Resource } from '../../components/ui.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api, get } from '../../services/api.js'
import { dateLabel, statusLabel } from '../../utils/format.js'
import { FormStatus, Pagination, SearchTools } from './tools.jsx'
import { useAdminTable, useSave } from './adminData.js'

const statuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']
const transitions = { pending: [], confirmed: ['processing', 'cancelled'], processing: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] }

export function AdminOrders() {
  const table = useAdminTable('orders')
  return <><Heading eyebrow="Fulfilment" title="Orders" /><SearchTools table={table} label="Search by order number, name or email"><label className="grid gap-1.5 text-sm font-semibold">Order status<select className="field" name="status" defaultValue={table.params.get('status') || ''}><option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label></SearchTools><Resource state={table.state}>{({ items, page, pages }) => items.length ? <><OrderCards orders={items} admin /><Pagination page={page} pages={pages} go={table.go} /></> : <Empty title="No matching orders" />}</Resource></>
}

function UpdateOrder({ order, reload }) {
  const status = useSave(reload)
  const next = transitions[order.orderStatus].filter((value) => value !== 'cancelled' || order.paymentMethod === 'cod' || order.paymentStatus === 'refunded')
  const collect = order.paymentMethod === 'cod' && order.orderStatus === 'delivered' && order.paymentStatus !== 'paid'
  const refund = order.paymentMethod === 'razorpay' && order.paymentStatus === 'paid' && ['confirmed', 'processing', 'cancelled'].includes(order.orderStatus)
  const save = (data) => status.save(() => api.put(`/admin/orders/${order._id}/status`, data))
  return <section className="panel grid gap-3"><h2 className="text-lg font-semibold">Update order</h2><p className="text-sm">Status: <strong>{statusLabel(order.orderStatus)}</strong></p>
    {next.length > 0 && <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); save({ status: new FormData(event.currentTarget).get('status') }) }}><label className="grid gap-1 text-sm">Next status<select name="status" className="field">{next.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></label><button className="btn" disabled={status.busy}>Update fulfilment</button></form>}
    {collect && <button className="btn" disabled={status.busy} onClick={() => save({ paymentStatus: 'paid' })}>Record COD payment</button>}
    {refund && <p className="text-sm text-muted">If this order needs a refund, process the full refund in Razorpay. ShopZen updates the payment status from the refund webhook.</p>}
    <FormStatus status={status} />
  </section>
}

export function AdminOrderDetails() {
  const { id } = useParams()
  const state = useResource((signal) => get(`/admin/orders/${encodeURIComponent(id)}`, { signal }), id)
  return <><Link className="text-link mb-4 inline-block text-sm" to="/admin/orders">Back to orders</Link><Heading eyebrow="Fulfilment" title={`Order #${id.slice(-8).toUpperCase()}`} /><Resource state={state}>{(order) => <OrderView order={order}><UpdateOrder order={order} reload={state.reload} /></OrderView>}</Resource></>
}

function CustomerRow({ customer, reload }) {
  const status = useSave(reload)
  return <article className="panel flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><strong>{customer.name}</strong><p className="break-all text-sm text-muted">{customer.email}</p><p className="mt-1 text-xs text-muted">Joined {dateLabel(customer.createdAt)} · {customer.disabled ? 'Disabled' : 'Active'}</p><FormStatus status={status} /></div><button className="btn btn-light" disabled={status.busy} onClick={() => status.save(() => api.patch(`/admin/customers/${customer._id}`, { disabled: !customer.disabled }))}>{customer.disabled ? 'Enable account' : 'Disable account'}</button></article>
}

export function AdminCustomers() {
  const table = useAdminTable('customers')
  return <><Heading eyebrow="Account management" title="Customers" /><SearchTools table={table} label="Search by name or email" /><Resource state={table.state}>{({ items, page, pages }) => items.length ? <><div className="grid gap-3">{items.map((customer) => <CustomerRow key={customer._id} customer={customer} reload={table.state.reload} />)}</div><Pagination page={page} pages={pages} go={table.go} /></> : <Empty title="No matching customers" />}</Resource></>
}
