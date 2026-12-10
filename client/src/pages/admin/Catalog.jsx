import { useState } from 'react'
import { Empty, Field, Heading, Photo, Resource } from '../../components/ui.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api, get } from '../../services/api.js'
import { money } from '../../utils/format.js'
import { FormStatus, Pagination, SearchTools } from './tools.jsx'
import { slugFrom, uploadImages, useAdminTable, useSave } from './adminData.js'

const accepts = 'image/jpeg,image/png,image/webp'

function ProductEditor({ product, categories, cancel, saved }) {
  const [images, setImages] = useState(product?.images || [])
  const [files, setFiles] = useState([])
  const status = useSave(saved)
  async function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    status.save(async () => {
      if (!images.length && !files.length) throw new Error('Select at least one product image.')
      if (images.length + files.length > 8) throw new Error('A product can have up to eight images.')
      const price = Math.round(Number(values.price) * 100)
      const compareAtPrice = values.compareAtPrice ? Math.round(Number(values.compareAtPrice) * 100) : null
      if (compareAtPrice && compareAtPrice <= price) throw new Error('Original price must exceed current price.')
      const payload = { name: values.name, slug: values.slug.trim() || slugFrom(values.name), description: values.description,
        category: values.category, price, compareAtPrice, stock: Number(values.stock), tags: values.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        featured: values.featured === 'on', active: values.active === 'on', images: [...images, ...await uploadImages(files)] }
      return product?._id ? api.put(`/admin/products/${product._id}`, payload) : api.post('/admin/products', payload)
    })
  }
  return <form className="panel mb-5 grid gap-4" onSubmit={submit}><h2 className="section-title">{product?._id ? 'Edit product' : 'Add product'}</h2>
    <div className="grid gap-4 sm:grid-cols-2"><Field id="name" label="Product name" required minLength={2} maxLength={160} defaultValue={product?.name} /><Field id="slug" label="URL slug (optional)" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={160} defaultValue={product?.slug} />
      <Field id="price" label="Current price (₹)" type="number" min="0.01" max="1000000" step="0.01" required defaultValue={product ? product.price / 100 : ''} /><Field id="compareAtPrice" label="Original price (₹)" type="number" min="0.01" max="1000000" step="0.01" defaultValue={product?.compareAtPrice ? product.compareAtPrice / 100 : ''} />
      <Field id="stock" label="Stock" type="number" min="0" max="100000" required defaultValue={product?.stock ?? 0} /><label className="text-sm font-semibold">Category<select name="category" className="field mt-1" required defaultValue={product?.category?._id || ''}><option value="">Select a category</option>{categories.filter((category) => category.active || category._id === product?.category?._id).map((category) => <option key={category._id} value={category._id}>{category.name}{category.active ? '' : ' (disabled)'}</option>)}</select></label></div>
    <label className="grid gap-1 text-sm font-semibold">Description<textarea name="description" className="field" rows="4" minLength={10} maxLength={4000} required defaultValue={product?.description} /></label>
    <Field id="tags" label="Tags (comma separated)" maxLength={820} defaultValue={product?.tags?.join(', ')} />
    <div className="flex flex-wrap gap-2">{images.map((image, index) => <div key={`${image}-${index}`} className="rounded border border-line p-2"><Photo src={image} alt={`Product image ${index + 1}`} className="size-14 object-contain" /><button type="button" className="text-link text-xs" onClick={() => setImages((current) => current.filter((_, i) => i !== index))}>Remove</button></div>)}</div>
    <Field id="images" label="Upload JPG, PNG or WebP images" type="file" accept={accepts} multiple onChange={(event) => setFiles(Array.from(event.target.files))} />
    <div className="flex flex-wrap gap-5 text-sm"><label><input type="checkbox" name="active" defaultChecked={product?.active ?? true} /> Listed in storefront</label><label><input type="checkbox" name="featured" defaultChecked={product?.featured} /> Feature in trending</label></div>
    <FormStatus status={status} /><div className="flex flex-wrap gap-2"><button className="btn" disabled={status.busy}>Save product</button><button className="btn btn-light" type="button" onClick={cancel} disabled={status.busy}>Cancel</button></div>
  </form>
}

export function AdminProducts() {
  const table = useAdminTable('products')
  const categories = useResource((signal) => get('/admin/categories', { signal }), 'admin-product-categories')
  const [editor, setEditor] = useState(null)
  const [archiveId, setArchiveId] = useState(null)
  const archive = useSave(() => { setArchiveId(null); table.state.reload() })
  function edit(product) { setEditor(product); window.scrollTo({ top: 0 }) }
  return <><Heading eyebrow="Catalogue management" title="Products and inventory" /><button className="btn mb-4" onClick={() => edit({})}>Add a product</button>
    {editor && <Resource state={categories}>{(options) => <ProductEditor key={editor._id || 'new'} product={editor._id ? editor : null} categories={options} cancel={() => setEditor(null)} saved={() => { setEditor(null); table.state.reload() }} />}</Resource>}
    <SearchTools table={table} label="Search products" /><FormStatus status={archive} />
    <Resource state={table.state}>{({ products, page, pages }) => products.length ? <><div className="grid gap-3">{products.map((product) => <article className="panel flex flex-wrap items-center justify-between gap-3" key={product._id}><div className="flex items-center gap-3"><Photo src={product.images[0]} alt="" className="size-12 shrink-0 bg-[#eeeee7] object-contain" /><div><strong>{product.name}</strong><p className="text-sm text-muted">{product.category?.name || 'Uncategorised'} · {money(product.price)} · {product.stock} in stock · {product.active ? 'Listed' : 'Archived'}</p></div></div><div className="flex flex-wrap gap-2"><button className="btn btn-light" onClick={() => edit(product)}>Edit</button>{product.active && (archiveId === product._id ? <><button className="btn" disabled={archive.busy} onClick={() => archive.save(() => api.delete(`/admin/products/${product._id}`))}>Confirm archive</button><button className="btn btn-light" onClick={() => setArchiveId(null)} disabled={archive.busy}>Cancel archive</button></> : <button className="btn btn-light" onClick={() => setArchiveId(product._id)}>Archive</button>)}</div></article>)}</div><Pagination page={page} pages={pages} go={table.go} /></> : <Empty title="No matching products" />}</Resource>
  </>
}

function CategoryEditor({ category, saved, cancel }) {
  const status = useSave(saved)
  async function submit(event) {
    event.preventDefault()
    const { name, slug, description, active, image } = Object.fromEntries(new FormData(event.currentTarget))
    status.save(async () => {
      const [uploaded] = image.size ? await uploadImages([image]) : []
      const data = { name, slug: slug.trim() || slugFrom(name), description, active: active === 'on', image: uploaded || category.image || '' }
      return category._id ? api.put(`/admin/categories/${category._id}`, data) : api.post('/admin/categories', data)
    })
  }
  return <form className="panel mb-5 grid gap-4" onSubmit={submit}><h2 className="section-title">{category._id ? 'Edit category' : 'Add category'}</h2><div className="grid gap-4 sm:grid-cols-2"><Field id="name" label="Category name" required minLength={2} maxLength={60} defaultValue={category.name} /><Field id="slug" label="URL slug (optional)" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" defaultValue={category.slug} /></div><Field id="description" label="Description" maxLength={500} defaultValue={category.description} /><Field id="image" label="Category image" type="file" accept={accepts} /><label className="text-sm"><input name="active" type="checkbox" defaultChecked={category.active ?? true} /> Show in storefront</label><FormStatus status={status} /><div className="flex gap-2"><button className="btn" disabled={status.busy}>Save category</button><button className="btn btn-light" type="button" disabled={status.busy} onClick={cancel}>Cancel</button></div></form>
}

export function AdminCategories() {
  const state = useResource((signal) => get('/admin/categories', { signal }), 'admin-categories')
  const [editor, setEditor] = useState(null)
  return <><Heading eyebrow="Catalogue management" title="Categories" /><button className="btn mb-4" onClick={() => setEditor({})}>Add a category</button>{editor && <CategoryEditor category={editor} key={editor._id || 'new'} cancel={() => setEditor(null)} saved={() => { setEditor(null); state.reload() }} />}<Resource state={state}>{(categories) => categories.length ? <div className="grid gap-3">{categories.map((category) => <article className="panel flex flex-wrap items-center justify-between gap-3" key={category._id}><div><strong>{category.name}</strong><p className="text-sm text-muted">{category.slug} · {category.active ? 'Visible' : 'Disabled'}</p></div><button className="btn btn-light" onClick={() => { setEditor(category); window.scrollTo({ top: 0 }) }}>Edit</button></article>)}</div> : <Empty title="No categories yet" />}</Resource></>
}
