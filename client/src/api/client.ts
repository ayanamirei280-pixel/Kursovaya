import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { useQuery } from '@tanstack/react-query'
import type { Paged, User } from './types'

export const api = axios.create({ baseURL: '/api/v1' })

let token: string | null = null
let onSessionLost = () => {}
let refreshing: Promise<{ user: User; accessToken: string } | null> | null = null

export const setToken = (value: string | null) => (token = value)
export const setSessionLostHandler = (handler: () => void) => (onSessionLost = handler)

/** Один запрос обновления на всех: refresh-токен одноразовый. */
export function refreshSession() {
  refreshing ??= axios
    .post('/api/v1/auth/refresh')
    .then((res) => {
      token = res.data.data.accessToken
      return res.data.data
    })
    .catch(() => {
      token = null
      return null
    })
    .finally(() => (refreshing = null))
  return refreshing
}

api.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as InternalAxiosRequestConfig & { retried?: boolean }
  if (error.response?.status !== 401 || !config || config.retried || config.url?.startsWith('/auth/')) {
    throw error
  }
  config.retried = true
  if (!(await refreshSession())) {
    delete config.headers.Authorization
    onSessionLost()
  }
  return api(config)
})

export const errorText = (error: unknown) =>
  (error as AxiosError<{ error?: { message?: string } }>)?.response?.data?.error?.message ??
  'Не удалось выполнить запрос. Проверьте, запущен ли сервер.'

/** GET с ответом вида { data } */
export function useData<T>(path: string, params?: Record<string, unknown>, enabled = true) {
  return useQuery({
    queryKey: [path, params],
    queryFn: async () => (await api.get<{ data: T }>(path, { params })).data.data,
    enabled,
  })
}

/** GET списка с пагинацией: { data, meta } */
export function useList<T>(path: string, params?: Record<string, unknown>, enabled = true) {
  return useQuery({
    queryKey: [path, params],
    queryFn: async () => (await api.get<Paged<T>>(path, { params })).data,
    enabled,
  })
}
