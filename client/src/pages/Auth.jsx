import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ErrorMessage, Field, Heading, Loading } from '../components/ui.jsx'
import { useSession } from '../context/sessionContext.js'
import { messageOf } from '../services/api.js'

export default function Auth({ signup = false }) {
  const session = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [status, setStatus] = useState({})
  const from = location.state?.from
  const destination = from?.pathname?.startsWith('/') && !from.pathname.startsWith('//') ? from : '/'
  if (session.loading) return <Loading />
  if (session.user) return <Navigate to={destination} state={from?.state} replace />

  async function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if (signup && values.password !== values.confirmPassword) { setStatus({ error: 'Passwords must match.' }); return }
    setStatus({ busy: true })
    try {
      await session.authenticate(signup ? 'register' : 'login', values)
      navigate(destination, { replace: true, state: from?.state })
    } catch (error) { setStatus({ error: messageOf(error) }) }
  }

  return <div className="mx-auto grid max-w-4xl overflow-hidden rounded-lg border border-line bg-white md:grid-cols-[.8fr_1fr]">
    <aside className="hidden bg-pine p-9 text-white md:block"><p className="eyebrow !text-celery">Your ShopZen</p><p className="section-title mt-5">A little more personal.</p><p className="mt-4 text-sm leading-relaxed text-[#d7e4d5]">Save favourites, pick up where you left off, and follow every delivery in one place.</p></aside>
    <div className="p-5 sm:p-9"><Heading eyebrow="Your account" title={signup ? 'Join ShopZen' : 'Welcome back'} />
      <form onSubmit={submit} className="grid gap-4">
        {signup && <Field id="name" label="Full name" autoComplete="name" minLength={2} maxLength={100} required />}
        <Field id="email" label="Email address" type="email" autoComplete="email" required maxLength={254} />
        <Field id="password" label="Password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined} required />
        {signup && <Field id="confirmPassword" label="Confirm password" type="password" autoComplete="new-password" minLength={8} required />}
        <ErrorMessage error={status.error || session.error} />
        <button className="btn" disabled={status.busy}>{status.busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
      </form>
      <p className="mt-5 text-sm text-muted">{signup ? 'Already have an account?' : 'New to ShopZen?'} <Link to={signup ? '/login' : '/register'} state={location.state} className="text-link">{signup ? 'Sign in' : 'Create an account'}</Link></p>
    </div>
  </div>
}
