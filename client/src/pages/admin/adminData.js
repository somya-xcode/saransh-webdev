import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useResource } from '../../hooks/useResource.js'
import { api, get, messageOf } from '../../services/api.js'

export function useAdminTable(endpoint) {
  const [params, setParams] = useSearchParams()
  const state = useResource((signal) => get(`/admin/${endpoint}?${params}`, { signal }), `${endpoint}:${params}`)
  function search(event) {
    event.preventDefault()
    setParams([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]).filter(([, value]) => value))
  }
  function go(page) { const next = new URLSearchParams(params); next.set('page', page); setParams(next) }
  return { state, params, search, go }
}

export function useSave(onSaved) {
  const [status, setStatus] = useState({})
  async function save(action) {
    setStatus({ busy: true })
    try { const result = await action(); onSaved?.(result); setStatus({ success: true }) }
    catch (error) { setStatus({ error: messageOf(error) }) }
  }
  return { ...status, save }
}

export const slugFrom = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 160).replace(/-$/, '')

export async function uploadImages(files) {
  if (!files.length) return []
  const body = new FormData()
  for (const file of files) body.append('images', file)
  const { data } = await api.post('/admin/uploads', body)
  return data.images
}
