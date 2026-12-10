import { useEffect, useState } from 'react'
import { api, get, messageOf } from '../services/api.js'
import { Session } from './sessionContext.js'

export function SessionProvider({ children }) {
  const [session, setSession] = useState({ loading: true, user: null })
  const [notice, setNotice] = useState(null)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const expire = () => setSession({ loading: false, user: null })
    window.addEventListener('aura:session-expired', expire)
    get('/auth/me', { signal: controller.signal }).then((user) => {
      if (!controller.signal.aborted) setSession({ loading: false, user })
    }).catch((error) => {
      if (!controller.signal.aborted) setSession({ loading: false, user: null, error: error.response?.status === 401 ? null : messageOf(error) })
    })
    return () => { controller.abort(); window.removeEventListener('aura:session-expired', expire) }
  }, [revision])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4200)
    return () => clearTimeout(timer)
  }, [notice])

  async function authenticate(mode, values) {
    const { data: user } = await api.post(`/auth/${mode}`, values)
    setSession({ user, loading: false })
    return user
  }

  async function logout() {
    await api.post('/auth/logout')
    setSession({ user: null, loading: false })
  }

  function retry() { setSession({ loading: true, user: null }); setRevision((value) => value + 1) }

  return <Session.Provider value={{ ...session, authenticate, logout, retry, notice, notify: (text, error = false) => setNotice({ text, error }), dismiss: () => setNotice(null) }}>{children}</Session.Provider>
}
