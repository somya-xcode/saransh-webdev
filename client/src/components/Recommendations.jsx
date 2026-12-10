import { ProductGrid } from './ProductCard.jsx'
import { Empty, Resource } from './ui.jsx'
import { useResource } from '../hooks/useResource.js'
import { get } from '../services/api.js'

export function Recommendations({ productId }) {
  const state = useResource((signal) => get(`/recommendations${productId ? `/${productId}` : ''}`, { signal }), productId || 'featured-picks')
  return <section className="my-10" aria-label="Recommended For You"><p className="eyebrow mb-2">The curated edit</p><h2 className="section-title mb-4">Recommended For You</h2><Resource state={state}>{(products) => products.length ? <ProductGrid products={products} /> : <Empty title="No recommendations yet" />}</Resource></section>
}
