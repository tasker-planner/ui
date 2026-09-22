import { ApiError, type Task, type TaskPage, type TaskUpdate, type TokenPairResponse, type User } from './types'

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

const ACCESS_KEY = 'access_token'
const REFRESH_KEY = 'refresh_token'

export function hasSession(): boolean {
  return localStorage.getItem(REFRESH_KEY) !== null
}

function saveTokens(pair: TokenPairResponse) {
  localStorage.setItem(ACCESS_KEY, pair.access_token)
  localStorage.setItem(REFRESH_KEY, pair.refresh_token)
}

function clearTokens() {
  localStorage.removeItem(ACCESS_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

// Колбэк "сессия умерла" — App подписывается и показывает экран логина.
let onSessionExpired: () => void = () => {}
export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler
}

async function parseError(resp: Response): Promise<ApiError> {
  try {
    const body = await resp.json()
    return new ApiError(resp.status, body.message ?? resp.statusText)
  } catch {
    return new ApiError(resp.status, resp.statusText)
  }
}

// Единственный refresh на все параллельные 401 (single-flight).
let refreshing: Promise<boolean> | null = null

function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = localStorage.getItem(REFRESH_KEY)
    if (refreshToken === null) return false

    const resp = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    if (!resp.ok) return false

    saveTokens(await resp.json())
    return true
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  const access = localStorage.getItem(ACCESS_KEY)
  if (access !== null) {
    headers.set('Authorization', `Bearer ${access}`)
  }

  const resp = await fetch(BASE_URL + path, { ...init, headers })

  if (resp.status === 401 && !retried) {
    if (await refreshSession()) {
      return request(path, init, true)
    }
    clearTokens()
    onSessionExpired()
  }

  if (!resp.ok) {
    throw await parseError(resp)
  }

  if (resp.status === 204) {
    return undefined as T
  }
  return resp.json()
}

export const api = {
  async register(email: string, password: string): Promise<User> {
    const pair = await request<TokenPairResponse>('/user', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    saveTokens(pair)
    return pair.user!
  },

  async login(email: string, password: string): Promise<User> {
    const pair = await request<TokenPairResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    saveTokens(pair)
    return pair.user!
  },

  async logout(): Promise<void> {
    const refreshToken = localStorage.getItem(REFRESH_KEY)
    clearTokens()
    if (refreshToken !== null) {
      await fetch(`${BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      }).catch(() => {})
    }
  },

  me(): Promise<User> {
    return request('/user')
  },

  async listTasks(opts: { done?: boolean; limit?: number; offset?: number; sort?: string } = {}): Promise<TaskPage> {
    const params = new URLSearchParams()
    if (opts.done !== undefined) params.set('done', String(opts.done))
    if (opts.limit !== undefined) params.set('limit', String(opts.limit))
    if (opts.offset !== undefined) params.set('offset', String(opts.offset))
    if (opts.sort !== undefined) params.set('sort', opts.sort)
    const qs = params.toString()
    const resp = await request<TaskPage>('/tasks' + (qs !== '' ? `?${qs}` : ''))
    return { tasks: resp.tasks ?? [], total: resp.total }
  },

  createTask(title: string, description = ''): Promise<Task> {
    return request('/tasks', {
      method: 'POST',
      body: JSON.stringify({ title, description }),
    })
  },

  updateTask(id: string, update: TaskUpdate): Promise<Task> {
    return request(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(update),
    })
  },

  deleteTask(id: string): Promise<void> {
    return request(`/tasks/${id}`, { method: 'DELETE' })
  },
}
