import { useEffect, useEffectEvent, useState } from 'react'
import { messageOf } from '../services/api.js'

export function useResource(load, key) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState(null)
  const loadResource = useEffectEvent((signal) => load(signal))
  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => loadResource(controller.signal)).then((data) => {
      if (!controller.signal.aborted) setState({ key, version, data })
    }).catch((error) => {
      if (!controller.signal.aborted) setState({ key, version, error: messageOf(error) })
    })
    return () => controller.abort()
  }, [key, version])
  const current = state?.key === key && state?.version === version ? state : null
  return { data: current?.data, error: current?.error, loading: !current, reload: () => setVersion((value) => value + 1) }
}
