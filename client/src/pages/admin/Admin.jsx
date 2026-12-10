import { LayoutDashboard, Package, ShoppingBag, Tags, Users } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { OrderCards } from '../../components/OrderView.jsx'
import { Empty, Heading, Resource } from '../../components/ui.jsx'
import { useResource } from '../../hooks/useResource.js'
import { get } from '../../services/api.js'
import { money } from '../../utils/format.js'

const tabs = [['/admin', 'Overview', LayoutDashboard], ['/admin/products', 'Products', Package], ['/admin/categories', 'Categories', Tags], ['/admin/orders', 'Orders', ShoppingBag], ['/admin/customers', 'Customers', Users]]

export function AdminLayout() {
  return <><p className="eyebrow mb-3">ShopZen store operations</p><nav className="mb-7 flex flex-wrap gap-2 border-b border-line pb-4" aria-label="Admin navigation">{tabs.map(([to, label, Icon]) => <NavLink end={to === '/admin'} key={to} className={({ isActive }) => `btn ${isActive ? '' : 'btn-light'}`} to={to}><Icon size={16} />{label}</NavLink>)}</nav><Outlet /></>
}

export function Dashboard() {
  const stats = useResource((signal) => get('/admin/stats', { signal }), 'admin-stats')
  return <><Heading eyebrow="Store performance" title="Overview">A snapshot of the ShopZen store.</Heading><Resource state={stats}>{(data) => {
    const metric = [['Active products', data.products], ['Total users', data.users], ['Total orders', data.orders], ['Pending and confirmed', data.pending], ['Paid sales', money(data.totalSales)]]
    const recent = data.recent
    return <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{metric.map(([label, value]) => <div className="panel" key={label}><p className="text-xs font-semibold text-muted">{label}</p><p className="mt-2 break-words text-2xl font-semibold">{value}</p></div>)}</div>
      <div className="grid gap-5 lg:grid-cols-2"><section><h2 className="section-title mb-3">Recent orders</h2>{recent.length ? <OrderCards orders={recent} admin /> : <Empty title="No orders yet" />}</section><section className="panel"><h2 className="section-title mb-3">Sales by month</h2>{data.monthlySales.length ? <dl className="grid gap-4">{data.monthlySales.map(({ _id, amount }) => <div key={_id}><div className="mb-1 flex justify-between gap-3 text-sm"><dt>{_id}</dt><dd>{money(amount)}</dd></div><meter aria-label={`Sales for ${_id}`} className="w-full" min={0} max={Math.max(...data.monthlySales.map((row) => row.amount))} value={amount} /></div>)}</dl> : <p className="text-sm text-muted">Paid orders will appear here.</p>}</section></div>
    </>
  }}</Resource></>
}
