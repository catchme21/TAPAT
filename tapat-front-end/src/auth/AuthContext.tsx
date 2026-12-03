import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setToken, setUnauthorizedHandler } from '../lib/api'
import type { Role } from './roles'

export interface SessionUser {
  mustChangePassword?: boolean
  id: number
  studentId: string
  fullName: string
  role: Role
}

interface LoginResult {
  accessToken: string
  user: SessionUser
}

interface AuthState {
  user: SessionUser | null
  login: (identifier: string, password: string, allowedRoles: Role[]) => Promise<SessionUser>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)
const KEY = 'tapat.session'

interface Stored {
  token: string
  user: SessionUser
}

function load(): Stored | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Stored) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Stored | null>(() => {
    const s = load()
    setToken(s?.token ?? null)
    return s
  })

  const logout = useCallback(() => {
    setToken(null)
    sessionStorage.removeItem(KEY)
    setSession(null)
  }, [])

  const login = useCallback(
    async (identifier: string, password: string, allowedRoles: Role[]) => {
      const res = await api<LoginResult>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      })
      // The portal buttons are only a UI step: check the role here, before saving anything.
      if (!allowedRoles.includes(res.user.role)) {
        throw new Error('This account cannot sign in through this portal.')
      }
      setToken(res.accessToken)
      const stored = { token: res.accessToken, user: res.user }
      sessionStorage.setItem(KEY, JSON.stringify(stored))
      setSession(stored)
      return res.user
    },
    [],
  )

  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const value = useMemo(() => ({ user: session?.user ?? null, login, logout }), [session, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

