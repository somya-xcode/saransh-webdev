import { configureStore, createSlice } from '@reduxjs/toolkit'

const guestKey = 'aura:guest-bag:v1'
function readGuest() {
  try {
    const data = JSON.parse(localStorage.getItem(guestKey))
    if (Array.isArray(data?.items)) return data
  } catch { /* Storage can be unavailable in private browsing. */ }
  return { items: [], key: null }
}

const shop = createSlice({
  name: 'shop',
  initialState: () => ({ guest: readGuest(), account: { userId: null, items: [], wishlist: [], loading: true } }),
  reducers: {
    setGuest(state, { payload }) { state.guest = payload },
    loadAccount(state, { payload }) { state.account = { userId: payload, items: [], wishlist: [], loading: true, revision: state.account.revision || 0 } },
    setAccount(state, { payload }) {
      if (state.account.userId === payload.userId) Object.assign(state.account, { loading: false, error: null }, payload)
    },
  },
})

export const { setGuest, loadAccount, setAccount } = shop.actions
export const createShopStore = () => configureStore({ reducer: { shop: shop.reducer } })
export const store = createShopStore()

export function persistGuest(dispatch, guest) {
  dispatch(setGuest(guest))
  try { localStorage.setItem(guestKey, JSON.stringify(guest)) } catch { /* Redux still retains the active bag. */ }
}
