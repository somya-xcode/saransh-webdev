import { Minus, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProductGrid } from '../components/ProductCard.jsx'
import { Summary } from '../components/Summary.jsx'
import { Empty, ErrorMessage, Heading, Loading, Photo } from '../components/ui.jsx'
import { useShopping } from '../hooks/useShopping.js'
import { totalsFor } from '../utils/totals.js'
import { money } from '../utils/format.js'

function CartRow({ product, quantity }) {
  const { busy, change } = useShopping()
  const unavailable = product.stock < quantity
  return <article className="panel grid grid-cols-[72px_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[96px_minmax(0,1fr)]">
    <Link to={`/product/${product.slug}`}><Photo src={product.images[0]} alt={product.name} className="aspect-square w-full rounded bg-[#eeeee7] object-contain p-2" /></Link>
    <div className="min-w-0"><div className="flex flex-wrap justify-between gap-x-4 gap-y-1"><Link className="font-semibold hover:underline" to={`/product/${product.slug}`}>{product.name}</Link><strong>{money(product.price * quantity)}</strong></div>
      <p className="mt-1 text-sm text-muted">{money(product.price)} each</p>{unavailable && <p className="mt-1 text-sm text-[#852e1b]">{product.stock ? `Only ${product.stock} left in stock.` : 'This item is out of stock.'}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2"><div className="flex items-center rounded border border-line"><button className="icon-btn !size-9" aria-label={`Decrease ${product.name} quantity`} disabled={busy || quantity <= 1 || !product.stock} onClick={() => change(product, Math.min(quantity - 1, product.stock), 'set')}><Minus size={15} /></button><span className="min-w-6 text-center text-sm" aria-label="Quantity">{quantity}</span><button className="icon-btn !size-9" aria-label={`Increase ${product.name} quantity`} disabled={busy || quantity >= Math.min(99, product.stock)} onClick={() => change(product, quantity + 1, 'set')}><Plus size={15} /></button></div><button className="icon-btn !size-9" aria-label={`Remove ${product.name}`} disabled={busy} onClick={() => change(product, 0, 'remove')}><Trash2 size={16} /></button></div>
    </div>
  </article>
}

export function Cart() {
  const { items, loading, error, retry } = useShopping()
  const count = items.reduce((sum, item) => sum + item.quantity, 0)
  const canCheckout = items.every(({ product, quantity }) => product.stock >= quantity)
  return <><Heading eyebrow="Ready when you are" title="Shopping bag">{count} {count === 1 ? 'item' : 'items'} in your bag</Heading>
    {loading ? <Loading /> : error ? <ErrorMessage error={error} retry={retry} /> : !items.length ? <Empty title="Your bag is empty" link="/shop" action="Explore the collection" /> :
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]"><div className="grid gap-3">{items.map((item) => <CartRow {...item} key={item.product._id} />)}<Link className="text-link mt-2 justify-self-start text-sm" to="/shop">Continue shopping</Link></div><Summary totals={totalsFor(items)}>{canCheckout ? <Link className="btn mt-5 w-full" to="/checkout">Proceed to checkout</Link> : <p className="mt-5 text-sm text-[#852e1b]">Adjust unavailable items to continue.</p>}</Summary></div>}
  </>
}

export function Wishlist() {
  const { wishlist, loading, error, retry } = useShopping()
  return <><Heading eyebrow="Your ShopZen" title="Wishlist">Keep your favourite finds close.</Heading>
    {loading ? <Loading /> : error ? <ErrorMessage error={error} retry={retry} /> : wishlist.length ? <ProductGrid products={wishlist} savedPage /> : <Empty title="No saved products yet" description="Tap the heart on a product to save it here." link="/shop" action="Explore the collection" />}
  </>
}
