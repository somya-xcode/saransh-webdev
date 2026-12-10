import { ArrowRight, ImageOff, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { money } from '../utils/format.js'

export function Price({ product }) {
  return <div className="flex flex-wrap items-baseline gap-x-2"><strong>{money(product.price)}</strong>{product.compareAtPrice > product.price && <del className="text-sm text-muted">{money(product.compareAtPrice)}</del>}</div>
}

export function Photo({ src, alt, className = '', eager = false }) {
  const [failed, setFailed] = useState(null)
  return src && src !== failed
    ? <img src={src} alt={alt} className={className} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(src)} />
    : <div className={`grid place-items-center bg-[#eeeee7] text-muted ${className}`} role="img" aria-label={alt || 'Image unavailable'}><ImageOff size={22} /></div>
}

export function Loading({ label = 'Loading…' }) {
  return <div role="status" className="flex min-h-28 items-center justify-center gap-2 text-sm text-muted"><LoaderCircle className="animate-spin" size={18} /> {label}</div>
}

export function ErrorMessage({ error, retry }) {
  if (!error) return null
  return <div role="alert" className="my-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#eec9ba] bg-[#fff3ec] p-3 text-sm text-[#852e1b]">{error}{retry && <button className="font-semibold underline" onClick={retry}>Try again</button>}</div>
}

export function Empty({ title, description, link, action }) {
  return <div className="panel my-6 py-12 text-center"><h2 className="section-title">{title}</h2>{description && <p className="mt-3 text-muted">{description}</p>}{link && <Link className="btn mt-5" to={link}>{action} <ArrowRight size={16} /></Link>}</div>
}

export function Resource({ state, children }) {
  if (state.loading) return <Loading />
  if (state.error) return <ErrorMessage error={state.error} retry={state.reload} />
  return children(state.data)
}

export function Field({ label, id, ...props }) {
  return <div><label className="label" htmlFor={id}>{label}</label><input className="field" id={id} name={id} {...props} /></div>
}

export function Heading({ eyebrow, title, children }) {
  return <header className="mb-7"><p className="eyebrow mb-3">{eyebrow}</p><h1 className="title">{title}</h1>{children && <p className="mt-3 text-muted">{children}</p>}</header>
}
