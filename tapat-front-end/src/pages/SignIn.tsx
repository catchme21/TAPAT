import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import AuthBackground from '../components/AuthBackground'
import { BackIcon, LockIcon, UserIcon } from '../components/icons'
import { useAuth } from '../auth/AuthContext'
import { PORTALS, type PortalId } from '../auth/roles'
import { ApiError } from '../lib/api'

export default function SignIn() {
  const { portal } = useParams()
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const cfg = PORTALS[portal as PortalId]
  if (!cfg) return <Navigate to="/welcome" replace />
  if (user) return <Navigate to="/app" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(identifier.trim(), password, cfg.roles)
      navigate('/app', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setError('Invalid ID or password.')
      else setError(err instanceof Error ? err.message : 'Sign in failed.')
    } finally {
      setBusy(false)
    }
  }

  const field =
    'flex h-14 items-center gap-3 rounded-xl border border-slate-300 bg-white/95 px-4 text-brand focus-within:ring-2 focus-within:ring-brand'

  return (
    <AuthBackground>
      <h2 className="text-xl font-extrabold text-brand">Welcome Back!</h2>
      <p className="text-sm text-brand">Sign in your account</p>
      <form onSubmit={onSubmit} className="mt-6 flex w-full max-w-md flex-col gap-4">
        <Link to="/welcome" aria-label="Back" className="w-fit text-white drop-shadow">
          <BackIcon />
        </Link>
        <label className={field}>
          <UserIcon />
          <input
            className="flex-1 bg-transparent text-slate-800 outline-none placeholder:text-slate-400"
            placeholder={cfg.idLabel}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label className={field}>
          <LockIcon />
          <input
            type="password"
            className="flex-1 bg-transparent text-slate-800 outline-none placeholder:text-slate-400"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="text-center text-sm font-semibold text-danger">{error}</p>}
        <Link to="/forgot-password" className="text-center text-sm text-brand hover:underline">
          Forgot Password?
        </Link>
        <button
          type="submit"
          disabled={busy}
          className="h-14 rounded-xl bg-brand text-xl text-white shadow hover:brightness-110 disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthBackground>
  )
}

