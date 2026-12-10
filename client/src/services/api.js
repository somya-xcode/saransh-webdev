import axios from 'axios'

export const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 20000 })
export const get = (path, config) => api.get(path, config).then(({ data }) => data)
export const messageOf = (error) => error?.response?.data?.message || error?.message || 'Something went wrong.'

api.interceptors.response.use(undefined, (error) => {
  if (error.response?.status === 401 && !error.config?.url?.startsWith('/auth/')) {
    window.dispatchEvent(new Event('aura:session-expired'))
  }
  return Promise.reject(error)
})
