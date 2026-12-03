import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'

export default function ChangePassword() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (next.length < 8) return setError('Use at least 8 characters.')
    if (next !== confirm) return setError('The new passwords do not match.')
    setBusy(true)
    try {
      await api('/auth/change-password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      // Old tokens stop working after a change, so sign in again.
      navigate('/welcome', { replace: true, state: { notice: 'Password updated. Please sign in again.' } })
      logout()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the password.')
    } finally {
      setBusy(false)
    }
  }

  const input = 'h-12 w-full rounded-xl border border-slate-300 bg-white px-4 outline-none focus:ring-2 focus:ring-brand'

  return (
    <form onSubmit={onSubmit} className="max-w-md rounded-2xl bg-white p-6 shadow">
      <h2 className="text-xl font-extrabold text-brand">Set a new password</h2>
      <p className="mb-5 text-sm text-slate-600">Use a password you have not used before.</p>
      {user?.mustChangePassword && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">You must set a new password before you can continue.</p>}
      <label className="mb-1 block text-sm font-bold text-brand">Current password</label>
      <input type="password" className={`${input} mb-4`} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
      <label className="mb-1 block text-sm font-bold text-brand">New password</label>
      <input type="password" className={`${input} mb-4`} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
      <label className="mb-1 block text-sm font-bold text-brand">Confirm password</label>
      <input type="password" className={`${input} mb-4`} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
      {error && <p className="mb-3 text-sm font-semibold text-danger">{error}</p>}
      <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-brand text-lg text-white disabled:opacity-60">
        {busy ? 'Updating…' : 'Update password'}
      </button>
    </form>
  )
}


