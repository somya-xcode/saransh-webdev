import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useSession } from '../context/sessionContext.js'
import { Empty, ErrorMessage, Loading } from './ui.jsx'

export function Protected({ admin = false }) {
  const session = useSession()
  const location = useLocation()
  if (session.loading) return <Loading label="Checking your session…" />
  if (session.error) return <ErrorMessage error={session.error} retry={session.retry} />
  if (!session.user) return <Navigate to="/login" state={{ from: location }} replace />
  if (admin && session.user.role !== 'admin') return <Empty title="Access restricted" description="An administrator account is required." link="/" action="Back to ShopZen" />
  return <Outlet />
}
