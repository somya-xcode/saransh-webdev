import { ArrowUpRight, Heart, ShoppingBag, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useShopping } from '../hooks/useShopping.js'
import { Photo, Price } from './ui.jsx'

export function ProductCard({ product, savedPage = false }) {
  const shopping = useShopping()
  const saved = shopping.wishlist.some((item) => item._id === product._id)
  const href = `/product/${product.slug}`
  const discount = product.compareAtPrice > product.price && Math.round((1 - product.price / product.compareAtPrice) * 100)
  return <article className="group min-w-0 overflow-hidden rounded-lg border border-line bg-white transition-shadow hover:shadow-md">
    <div className="relative bg-[#f0eee8]">
      <Link to={href} className="block" aria-label={`View ${product.name}`}><Photo src={product.images[0]} alt="" className="aspect-[5/4] w-full object-contain p-5 transition-transform group-hover:scale-[1.04]" /></Link>
      {!!discount && <span className="pill absolute left-2 top-2">−{discount}%</span>}
      <button type="button" className="icon-btn absolute right-2 top-2 !size-9 bg-white" aria-pressed={saved} aria-label={`${saved ? 'Remove from wishlist' : 'Save to wishlist'}: ${product.name}`} disabled={shopping.loading || shopping.busy || !!shopping.error} onClick={() => shopping.toggle(product)}><Heart size={17} fill={saved ? 'currentColor' : 'none'} /></button>
    </div>
    <div className="grid gap-1.5 p-3 sm:p-4">
      <div className="flex flex-wrap justify-between gap-x-2 text-xs text-muted"><span>{product.category?.name || 'ShopZen Collection'}</span>{product.numReviews > 0 && <span className="inline-flex items-center gap-1"><Star size={12} fill="#b17b3e" color="#b17b3e" /> {product.rating.toFixed(1)}</span>}</div>
      <Link to={href} className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 hover:underline">{product.name}</Link>
      <Price product={product} />
      <span className={`text-xs ${product.stock ? 'text-muted' : 'text-[#852e1b]'}`}>{product.stock ? 'In stock' : 'Out of stock'}</span>
      <button type="button" className="btn mt-1" disabled={!product.stock || shopping.loading || shopping.busy || !!shopping.error} onClick={() => savedPage ? shopping.move(product) : shopping.change(product, 1, 'add')}><ShoppingBag size={15} /> {savedPage ? 'Move to bag' : 'Add to bag'}</button>
      <Link className="btn btn-light mt-1" to={href}>View details <ArrowUpRight size={14} /></Link>
    </div>
  </article>
}

export function ProductGrid({ products, savedPage }) {
  return <div className="product-grid">{products.map((product) => <ProductCard product={product} key={product._id} savedPage={savedPage} />)}</div>
}
