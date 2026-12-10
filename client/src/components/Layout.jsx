import { ArrowUpRight, Heart, Search, ShoppingBag, Sparkles, UserRound, X } from 'lucide-react'
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '../context/sessionContext.js'
import { useResource } from '../hooks/useResource.js'
import { useShopping } from '../hooks/useShopping.js'
import { get, messageOf } from '../services/api.js'

const year = new Date().getFullYear()

function Brand() {
  return <Link to="/" aria-label="ShopZen home" className="flex shrink-0 items-center gap-2 text-2xl font-bold tracking-tight"><Sparkles size={23} strokeWidth={1.8} /> ShopZen</Link>
}

function SearchBar() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const q = params.get('q') || ''
  return <form role="search" className="relative order-3 col-span-2 w-full sm:order-0 sm:col-span-1" onSubmit={(event) => {
    event.preventDefault()
    const term = new FormData(event.currentTarget).get('q').trim()
    navigate(`/shop${term ? `?${new URLSearchParams({ q: term })}` : ''}`)
  }}><input key={q} defaultValue={q} name="q" aria-label="Search products" placeholder="Search products, categories and more" className="field pr-12" maxLength={100} /><button aria-label="Submit search" className="icon-btn absolute inset-y-0 right-0" type="submit"><Search size={18} /></button></form>
}

export function Layout() {
  const session = useSession()
  const categories = useResource((signal) => get('/categories', { signal }), 'layout-categories')
  const navigate = useNavigate()
  const count = useShopping().items.reduce((total, item) => total + item.quantity, 0)
  return <>
    <a className="sr-only focus:not-sr-only" href="#main">Skip to content</a>
    <div className="bg-pine px-3 py-2 text-center text-xs font-semibold tracking-wide text-white">Free delivery on orders of ₹1,999 or more <span aria-hidden="true">·</span> Shipping across India</div>
    <header className="border-b border-line bg-cream">
      <div className="wrap grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-12">
        <Brand /><SearchBar />
        <div className="flex items-center justify-end gap-0.5 sm:gap-2">
          {!session.loading && (session.user ? <details className="relative"><summary aria-label="Account" className="icon-btn list-none"><UserRound size={20} /></summary><div className="absolute right-0 z-20 mt-1 grid w-40 gap-2 rounded-md border border-line bg-white p-3 text-sm shadow-sm"><strong>{session.user.name}</strong><Link to="/orders">My orders</Link>{session.user.role === 'admin' && <Link to="/admin">Admin dashboard</Link>}<button className="text-left" onClick={async () => { try { await session.logout(); navigate('/') } catch (error) { session.notify(messageOf(error), true) } }}>Sign out</button></div></details> : <><Link to="/login" className="icon-btn sm:hidden" aria-label="Sign in"><UserRound size={20} /></Link><Link to="/login" className="hidden px-1 text-sm font-semibold sm:inline">Sign in</Link><Link to="/register" className="hidden px-1 text-sm font-semibold lg:inline">Join ShopZen</Link></>)}
          <Link className="icon-btn" to="/wishlist" aria-label="Wishlist"><Heart size={20} /></Link>
          <Link className="icon-btn" to="/cart" aria-label={`Bag, ${count} ${count === 1 ? 'item' : 'items'}`}><ShoppingBag size={20} /><span className="absolute right-0 top-0 grid min-w-4 place-items-center rounded-full bg-pine px-1 text-[10px] text-white">{count}</span></Link>
        </div>
      </div>
      <nav aria-label="Categories" className="wrap flex min-h-10 flex-wrap items-center gap-x-6 gap-y-1 border-t border-line/70 py-2 text-sm font-semibold text-muted">
        <NavLink className="hover:text-ink" to="/shop">Shop all</NavLink>
        {categories.data?.map((category) => <Link key={category._id} className="hover:text-ink" to={`/shop?category=${category.slug}`}>{category.name}</Link>)}
        <Link className="ml-auto text-[#994c34]" to="/shop?collection=offers">The offer edit <ArrowUpRight className="inline" size={14} /></Link>
      </nav>
    </header>
    <main id="main" className="wrap min-h-[55vh] py-6 sm:py-9"><Outlet /></main>
    <footer className="mt-8 bg-pine text-white"><div className="wrap grid gap-8 py-10 sm:grid-cols-3"><div><Brand /><p className="mt-3 max-w-xs text-sm text-[#d7e4d5]">Good things, thoughtfully chosen. Explore everyday finds across fashion, beauty, home and tech.</p></div><div className="grid content-start gap-2 text-sm"><strong className="mb-1 tracking-wide">Explore</strong><Link to="/shop">Shop all products</Link><Link to="/shop?sort=newest">New arrivals</Link><Link to="/shop?collection=offers">Offers</Link></div><div className="grid content-start gap-2 text-sm"><strong className="mb-1 tracking-wide">Your ShopZen</strong><Link to="/orders">Track your orders</Link><Link to="/wishlist">Your wishlist</Link><Link to="/cart">Shopping bag</Link></div></div><div className="wrap border-t border-white/20 py-4 text-xs text-[#d7e4d5]">© {year} ShopZen · India · INR ₹</div></footer>
    {session.notice && <div role={session.notice.error ? 'alert' : 'status'} className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100%-2rem)] items-center gap-4 rounded-lg bg-pine p-4 text-sm text-white shadow-lg">{session.notice.text}<button aria-label="Dismiss message" onClick={session.dismiss}><X size={18} /></button></div>}
  </>
}
