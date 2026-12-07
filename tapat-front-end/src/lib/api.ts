const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let token: string | null = null
let onUnauthorized: (() => void) | null = null

export function setToken(t: string | null) {
  token = t
}

export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.()
    if (res.status === 429) {
      throw new ApiError(429, 'Too many attempts. Please wait a minute and try again.')
    }
    const msg = Array.isArray(body?.message) ? body.message.join(', ') : body?.message
    throw new ApiError(res.status, msg ?? 'Something went wrong')
  }
  return body as T
}


// Evidence images need the sign-in token, so they are loaded with fetch and shown from a blob.
export async function apiBlob(path: string): Promise<Blob> {
  const res = await fetch(`${API}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw new ApiError(res.status, 'Could not load the file')
  return res.blob()
}
