import { ArrowRight, PackageCheck, ShieldCheck, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProductGrid } from '../components/ProductCard.jsx'
import { Recommendations } from '../components/Recommendations.jsx'
import { Empty, Photo, Resource } from '../components/ui.jsx'
import { useResource } from '../hooks/useResource.js'
import { get } from '../services/api.js'

function ProductSection({ label, title, params }) {
  const state = useResource((signal) => get('/products', { params: { ...params, limit: 4 }, signal }), title)
  return <section className="mb-12" aria-label={title}>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-2"><div><p className="eyebrow mb-2">{label}</p><h2 className="section-title">{title}</h2></div><Link className="text-link inline-flex items-center gap-1 text-sm" to={`/shop?${new URLSearchParams(params)}`}>View collection <ArrowRight size={15} /></Link></div>
    <Resource state={state}>{({ products }) => products.length ? <ProductGrid products={products} /> : <Empty title="No products in this collection yet" />}</Resource>
  </section>
}

function Categories() {
  const state = useResource((signal) => get('/categories', { signal }), 'home-categories')
  return <section className="mb-12"><p className="eyebrow mb-2">Find your favourites</p><h2 className="section-title mb-5">Shop by category</h2><Resource state={state}>{(categories) => categories.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{categories.map((category) => <Link key={category._id} to={`/shop?category=${category.slug}`} className="group overflow-hidden rounded-lg border border-line bg-white text-center hover:border-pine"><Photo src={category.image} alt="" className="aspect-[5/4] w-full bg-[#efeee8] object-contain p-3 transition-transform group-hover:scale-105" /><span className="block p-3 text-sm font-semibold">{category.name}</span></Link>)}</div> : <Empty title="No categories yet" />}</Resource></section>
}

export default function Home() {
  return <>
    <section className="mb-6 grid overflow-hidden rounded-lg bg-[#e8eddd] md:grid-cols-[.9fr_1.1fr]">
      <div className="flex flex-col items-start justify-center px-6 py-10 sm:px-12 lg:py-14"><p className="eyebrow mb-4">The ShopZen edit · No. 01</p><h1 className="font-display text-[clamp(2.8rem,5.3vw,4.8rem)] leading-[.99] tracking-[-.05em]">Good things,<br />thoughtfully chosen.</h1><p className="my-5 max-w-sm text-sm leading-relaxed text-muted sm:text-base">Discover pieces that earn their place, from your morning routine to the rooms you come home to.</p><Link to="/shop" className="btn">Explore the collection <ArrowRight size={17} /></Link></div>
      <div className="relative min-h-52 overflow-hidden"><Photo src="/media/hero.webp" alt="Sunlit living room with natural textiles and warm wood furniture" className="absolute inset-0 h-full w-full object-cover" eager /></div>
    </section>
    <ul className="mb-12 grid gap-3 border-y border-line py-4 text-sm text-muted sm:grid-cols-3 sm:gap-1">
      <li className="flex items-center gap-2 sm:justify-center"><Truck size={19} /> Free delivery from ₹1,999</li>
      <li className="flex items-center gap-2 sm:justify-center"><ShieldCheck size={19} /> Secure checkout</li>
      <li className="flex items-center gap-2 sm:justify-center"><PackageCheck size={19} /> Order tracking</li>
    </ul>
    <Categories />
    <ProductSection label="In the spotlight" title="Trending now" params={{ collection: 'trending' }} />
    <section className="mb-12 flex flex-wrap items-center justify-between gap-5 rounded-lg bg-pine p-6 text-white sm:p-9"><div><p className="eyebrow mb-2 !text-celery">The offer edit</p><h2 className="section-title">Good finds for less.</h2><p className="mt-2 text-sm text-[#d7e4d5]">Discover current offers across the collection.</p></div><Link className="btn btn-light" to="/shop?collection=offers">Shop offers <ArrowRight size={16} /></Link></section>
    <ProductSection label="Popular picks" title="Best sellers" params={{ sort: 'popularity' }} />
    <ProductSection label="Just in" title="New arrivals" params={{ sort: 'newest' }} />
    <Recommendations />
  </>
}
