import { Filter, SearchX } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { ProductGrid } from '../components/ProductCard.jsx'
import { Empty, Field, Heading, Resource } from '../components/ui.jsx'
import { useResource } from '../hooks/useResource.js'
import { get } from '../services/api.js'

const sorts = [['newest', 'Newest first'], ['popularity', 'Popularity'], ['rating', 'Highest rated'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low']]
const paramsFor = (params, key, value) => {
  const next = new URLSearchParams(params)
  next.delete('page')
  if (value) next.set(key, value); else next.delete(key)
  return next
}

function Filters({ params, setParams, categories }) {
  function apply(event) {
    event.preventDefault()
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [key, raw] of new FormData(event.currentTarget)) {
      const value = raw.trim()
      if (value) next.set(key, ['minPrice', 'maxPrice'].includes(key) ? Math.round(Number(value) * 100) : value)
      else next.delete(key)
    }
    setParams(next)
  }
  return <form className="panel grid gap-4" onSubmit={apply} key={params.toString()}>
    <p className="flex items-center gap-2 font-semibold"><Filter size={17} /> Filters</p>
    <div><label className="label" htmlFor="category">Category</label><select className="field" id="category" name="category" defaultValue={params.get('category') || ''}><option value="">All categories</option>{categories.map((category) => <option key={category._id} value={category.slug}>{category.name}</option>)}</select></div>
    <Field id="minPrice" label="Minimum price (₹)" type="number" min="0" step="0.01" defaultValue={params.has('minPrice') ? Number(params.get('minPrice')) / 100 : ''} />
    <Field id="maxPrice" label="Maximum price (₹)" type="number" min="0" step="0.01" defaultValue={params.has('maxPrice') ? Number(params.get('maxPrice')) / 100 : ''} />
    <div><label className="label" htmlFor="rating">Minimum rating</label><select className="field" id="rating" name="rating" defaultValue={params.get('rating') || ''}><option value="">Any rating</option><option value="3">3 stars and up</option><option value="4">4 stars and up</option><option value="5">5 stars</option></select></div>
    <div><label className="label" htmlFor="availability">Availability</label><select className="field" id="availability" name="availability" defaultValue={params.get('availability') || ''}><option value="">Any availability</option><option value="in-stock">In stock</option><option value="out-of-stock">Out of stock</option></select></div>
    <Field id="tag" label="Product tag" maxLength={40} defaultValue={params.get('tag') || ''} placeholder="e.g. skincare" />
    <button className="btn">Apply filters</button><Link className="text-link text-center text-sm" to="/shop">Clear filters</Link>
  </form>
}

export default function Shop() {
  const [params, setParams] = useSearchParams()
  const state = useResource((signal) => get(`/products?${params}`, { signal }), params.toString())
  const categories = useResource((signal) => get('/categories', { signal }), 'shop-categories')
  const selectedCategory = categories.data?.find(({ slug }) => slug === params.get('category'))
  const title = params.get('q') ? `Results for “${params.get('q')}”` : selectedCategory?.name || (params.get('collection') === 'offers' ? 'The offer edit' : 'Shop the collection')
  function pageTo(page) { const next = new URLSearchParams(params); next.set('page', page); setParams(next) }
  return <>
    <Heading eyebrow="The ShopZen catalogue" title={title}>Explore everyday essentials and special finds.</Heading>
    <div className="grid items-start gap-5 md:grid-cols-[190px_minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside aria-label="Product filters"><Resource state={categories}>{(options) => <Filters params={params} setParams={setParams} categories={options} />}</Resource></aside>
      <section aria-label="Product results" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted" aria-live="polite">{state.data && `${state.data.total} products`}</p><label className="flex items-center gap-2 text-sm font-semibold">Sort by<select className="field !w-auto" value={params.get('sort') || 'newest'} onChange={(event) => setParams(paramsFor(params, 'sort', event.target.value))}>{sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
        <Resource state={state}>{({ products, page, pages }) => products.length ? <><ProductGrid products={products} />{pages > 1 && <nav aria-label="Catalogue pages" className="mt-6 flex flex-wrap items-center justify-center gap-3"><button className="btn btn-light" disabled={page === 1} onClick={() => pageTo(page - 1)}>Previous</button><span className="text-sm">{page} of {pages}</span><button className="btn btn-light" disabled={page >= pages} onClick={() => pageTo(page + 1)}>Next</button></nav>}</> : <><SearchX className="mx-auto text-muted" /><Empty title="No products found" description="Try a different search or remove some filters." link="/shop" action="See all products" /></>}</Resource>
      </section>
    </div>
  </>
}
