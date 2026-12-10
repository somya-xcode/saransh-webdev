import { ArrowLeft, Heart, ShoppingBag, Star } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ProductGrid } from '../components/ProductCard.jsx'
import { Recommendations } from '../components/Recommendations.jsx'
import { Empty, ErrorMessage, Photo, Price, Resource } from '../components/ui.jsx'
import { useSession } from '../context/sessionContext.js'
import { useResource } from '../hooks/useResource.js'
import { useShopping } from '../hooks/useShopping.js'
import { api, get, messageOf } from '../services/api.js'
import { dateLabel } from '../utils/format.js'

function Reviews({ product, reload }) {
  const session = useSession()
  const from = useLocation()
  const [status, setStatus] = useState({})
  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setStatus({ busy: true })
    try {
      await api.post(`/products/${product.slug}/reviews`, { rating: Number(form.get('rating')), comment: form.get('comment') })
      session.notify('Thanks for sharing your review.')
      reload()
    } catch (error) { setStatus({ error: messageOf(error) }) }
  }
  return <section className="my-10" aria-label="Customer reviews"><h2 className="section-title mb-4">Customer reviews</h2><div className="grid items-start gap-5 md:grid-cols-2">
    <div className="grid gap-3">{product.reviews?.length ? product.reviews.map((review) => <article className="panel" key={review._id}><p className="flex flex-wrap items-center gap-x-3 gap-y-1"><strong>{review.name}</strong><span className="pill"><Star size={13} /> {review.rating}/5</span>{review.createdAt && <time className="text-xs text-muted" dateTime={review.createdAt}>{dateLabel(review.createdAt)}</time>}</p><p className="mt-2 text-sm text-muted">{review.comment}</p></article>) : <Empty title="No reviews yet" description="Be the first to share your thoughts." />}</div>
    {!session.loading && (session.user ? <form className="panel grid gap-4" onSubmit={submit}><h3 className="text-lg font-semibold">Write a review</h3><label className="grid gap-1 text-sm font-semibold">Rating<select className="field" name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}</select></label><label className="grid gap-1 text-sm font-semibold">Your review<textarea className="field" rows="4" name="comment" minLength={5} maxLength={1000} required /></label><ErrorMessage error={status.error} /><button className="btn justify-self-start" disabled={status.busy}>Submit review</button></form> : <div className="panel text-sm"><Link className="text-link" to="/login" state={{ from }}>Sign in</Link> to leave a review.</div>)}
  </div></section>
}

function Related({ product }) {
  const state = useResource((signal) => get('/products', { params: { category: product.category?._id, exclude: product._id, limit: 4 }, signal }), product._id)
  return <section className="my-10"><h2 className="section-title mb-4">Related products</h2><Resource state={state}>{({ products }) => products.length ? <ProductGrid products={products} /> : <Empty title="No related products yet" />}</Resource></section>
}

function ProductContent({ product, reload }) {
  const [image, setImage] = useState(0)
  const [quantity, setQuantity] = useState(1)
  const shopping = useShopping()
  const navigate = useNavigate()
  const saved = shopping.wishlist.some((item) => item._id === product._id)
  const discount = product.compareAtPrice > product.price && Math.round((1 - product.price / product.compareAtPrice) * 100)
  return <>
    <div className="mb-5 flex flex-wrap items-center gap-3 text-sm text-muted"><Link to="/shop" className="text-link inline-flex items-center gap-1"><ArrowLeft size={14} /> Shop</Link>{product.category && <><span>/</span><Link to={`/shop?category=${product.category.slug}`} className="text-link">{product.category.name}</Link></>}</div>
    <div className="grid gap-7 md:grid-cols-2 lg:gap-12">
      <div><Photo src={product.images[image]} alt={`${product.name}, view ${image + 1}`} eager className="aspect-square max-h-[540px] w-full rounded-lg border border-line bg-[#eeeee7] object-contain p-8" /><div className="mt-3 flex flex-wrap gap-2">{product.images.map((source, index) => <button key={`${source}-${index}`} type="button" className={`rounded-md border-2 bg-white p-1 ${index === image ? 'border-pine' : 'border-line'}`} aria-label={`View image ${index + 1}`} aria-pressed={index === image} onClick={() => setImage(index)}><Photo src={source} alt="" className="size-12 object-contain sm:size-16" /></button>)}</div></div>
      <div className="min-w-0 pt-2"><p className="eyebrow mb-2">{product.category?.name || 'The ShopZen collection'}</p><h1 className="title">{product.name}</h1><p className="mt-3 flex items-center gap-2 text-sm text-muted"><Star size={16} fill={product.numReviews ? '#b17b3e' : 'none'} color="#b17b3e" />{product.numReviews ? `${product.rating.toFixed(1)} · ${product.numReviews} reviews` : 'Not yet rated'}</p><div className="my-5 flex flex-wrap items-center gap-3 text-2xl"><Price product={product} />{!!discount && <span className="pill">Save {discount}%</span>}</div><p className="leading-relaxed text-muted">{product.description}</p><p className="mt-4 text-sm font-semibold">{product.stock ? `${product.stock} in stock` : 'Currently out of stock'}</p>
      <div className="mt-5 flex flex-wrap items-end gap-2">{product.stock > 0 && <label className="grid gap-1 text-xs font-semibold">Quantity<select className="field" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))}>{Array.from({ length: Math.min(product.stock, 99) }, (_, index) => <option key={index + 1}>{index + 1}</option>)}</select></label>}
      <button className="btn" disabled={!product.stock || shopping.loading || shopping.busy || !!shopping.error} onClick={() => shopping.change(product, quantity, 'add')}><ShoppingBag size={16} /> Add to bag</button><button className="btn btn-light" disabled={!product.stock} onClick={() => navigate('/checkout', { state: { direct: { id: product._id, quantity } } })}>Buy now</button><button className="btn btn-light" aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} aria-pressed={saved} disabled={shopping.loading || shopping.busy || !!shopping.error} onClick={() => shopping.toggle(product)}><Heart size={17} fill={saved ? 'currentColor' : 'none'} /></button></div>
      <div className="mt-6 flex flex-wrap gap-2">{product.tags.map((tag) => <Link key={tag} to={`/shop?${new URLSearchParams({ tag })}`} className="pill hover:underline">{tag}</Link>)}</div></div>
    </div>
    <Reviews product={product} reload={reload} />
    <Related product={product} />
    <Recommendations productId={product._id} />
  </>
}

export default function Product() {
  const { id } = useParams()
  const state = useResource((signal) => get(`/products/${encodeURIComponent(id)}`, { signal }), id)
  return <Resource state={state}>{(product) => <ProductContent product={product} key={product._id} reload={state.reload} />}</Resource>
}
