import { useEffect, useState } from 'react'
import { useDispatch, useSelector, useStore } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../context/sessionContext.js'
import { loadAccount, persistGuest, setAccount } from '../redux/shop.js'
import { api, get, messageOf } from '../services/api.js'

export function ShoppingSync() {
  const { user } = useSession()
  const userId = user?._id || null
  const dispatch = useDispatch()
  const store = useStore()
  const revision = useSelector((state) => state.shop.account.revision)
  useEffect(() => {
    dispatch(loadAccount(userId))
    if (!userId) return
    const controller = new AbortController()
    const { signal } = controller
    const guest = store.getState().shop.guest
    const wishlist = get('/wishlist', { signal })
    const cart = guest.items.length
      ? api.post('/cart/merge', { key: guest.key, items: guest.items.map(({ product, quantity }) => ({ productId: product._id, quantity })) }, { signal }).then(({ data }) => {
        if (!signal.aborted && store.getState().shop.guest.key === guest.key) persistGuest(dispatch, { key: null, items: [] })
        return data
      }) : get('/cart', { signal })
    Promise.all([cart, wishlist]).then(([bag, saved]) => {
      if (!signal.aborted) dispatch(setAccount({ userId, items: bag.items, wishlist: saved.products }))
    }).catch((error) => {
      if (!signal.aborted) dispatch(setAccount({ userId, error: messageOf(error) }))
    })
    return () => controller.abort()
  }, [userId, revision, dispatch, store])
  return null
}

// Serialize authenticated writes so older responses do not replace newer state.
let writes = Promise.resolve()
export function useShopping() {
  const session = useSession()
  const userId = session.user?._id
  const { account, guest } = useSelector((state) => state.shop)
  const store = useStore()
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const from = useLocation()
  const [busy, setBusy] = useState(false)
  const items = userId ? (account.userId === userId ? account.items : []) : guest.items
  const wishlist = userId && account.userId === userId ? account.wishlist : []
  const loading = session.loading || !!userId && (account.loading || account.userId !== userId)

  async function run(action, success) {
    setBusy(true)
    try {
      if (userId) {
        const queued = writes.then(async () => {
          if (store.getState().shop.account.userId !== userId) throw new Error('Your session changed. Please try again.')
          return action()
        })
        writes = queued.catch(() => {})
        await queued
      } else await action()
      if (success) session.notify(success)
      return true
    } catch (error) { session.notify(messageOf(error), true); return false }
    finally { setBusy(false) }
  }

  function change(product, quantity, mode) {
    const paths = { add: ['post', '/cart'], set: ['put', '/cart'], remove: ['delete', `/cart/${product._id}`] }
    return run(async () => {
      if (userId) {
        const [method, url] = paths[mode]
        const { data } = await api({ method, url, data: mode === 'remove' ? undefined : { productId: product._id, quantity } })
        dispatch(setAccount({ userId, items: data.items }))
        return
      }
      const current = store.getState().shop.guest.items
      const existing = current.find((item) => item.product._id === product._id)
      const next = mode === 'add' ? (existing?.quantity || 0) + quantity : quantity
      const max = Math.min(product.stock, 99)
      if (mode !== 'remove' && next > max) throw new Error(`Only ${max} available for ${product.name}.`)
      if (mode !== 'remove' && !existing && current.length >= 100) throw new Error('Your bag can contain up to 100 different products.')
      const updated = mode === 'remove' ? current.filter((item) => item.product._id !== product._id)
        : existing ? current.map((item) => item === existing ? { product, quantity: next } : item)
          : [...current, { product, quantity: next }]
      persistGuest(dispatch, { items: updated, key: updated.length ? crypto.randomUUID() : null })
    }, mode === 'add' ? 'Added to your bag.' : null)
  }

  function toggle(product) {
    if (!userId) { navigate('/login', { state: { from } }); return }
    return run(async () => {
      const saved = store.getState().shop.account.wishlist.some((item) => item._id === product._id)
      const { data } = saved ? await api.delete(`/wishlist/${product._id}`) : await api.post('/wishlist', { productId: product._id })
      dispatch(setAccount({ userId, wishlist: data.products }))
    })
  }

  function move(product) {
    return run(async () => {
      const { data } = await api.post(`/wishlist/${product._id}/move`)
      dispatch(setAccount({ userId, wishlist: data.wishlist.products, items: data.cart.items }))
    }, 'Moved to your bag.')
  }
  const refreshCart = async () => {
    if (userId) dispatch(setAccount({ userId, items: (await get('/cart')).items }))
  }
  return { items, wishlist, loading, busy, change, toggle, move, refreshCart, error: userId ? account.error : null,
    retry: () => dispatch(setAccount({ userId, revision: Date.now() })) }
}
