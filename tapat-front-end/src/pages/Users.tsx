import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import Modal from '../components/Modal'
import { api } from '../lib/api'
import { ROLE_LABEL, type Role } from '../auth/roles'

interface UserRow {
  id: number
  studentId: string
  fullName: string
  email: string
  role: Role
  status: 'active' | 'inactive'
  createdAt: string
}

const CREATABLE: Role[] = ['student', 'instructor', 'officer', 'admin_dean']
const MANAGEABLE = new Set<Role>(CREATABLE)

interface FormState {
  studentId: string
  fullName: string
  email: string
  password: string
  role: Role
}
const EMPTY: FormState = { studentId: '', fullName: '', email: '', password: '', role: 'student' }

function randomPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('') + '#7'
}

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

export default function Users() {
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<FormState>(EMPTY)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<UserRow | null>(null)
  const [deletePw, setDeletePw] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setUsers(await api<UserRow[]>('/users'))
      setError('')
    } catch (e) {
      setError(msg(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter(
      (u) =>
        (roleFilter === 'all' || u.role === roleFilter) &&
        (!q || [u.studentId, u.fullName, u.email].some((v) => v.toLowerCase().includes(q))),
    )
  }, [users, search, roleFilter])

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    if (form.password.length < 8) return setFormError('The password needs at least 8 characters.')
    setBusy(true)
    try {
      await api('/users', {
        method: 'POST',
        body: JSON.stringify({
          studentId: form.studentId.trim(),
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
        }),
      })
      setNotice(`Account created for ${form.fullName.trim()}. Give them the temporary password and ask them to change it.`)
      setForm(EMPTY)
      setShowForm(false)
      await load()
    } catch (err) {
      setFormError(msg(err))
    } finally {
      setBusy(false)
    }
  }

  async function toggle(u: UserRow) {
    const status = u.status === 'active' ? 'inactive' : 'active'
    if (status === 'inactive' && !window.confirm(`Deactivate ${u.fullName}? They will not be able to sign in.`)) return
    try {
      await api(`/users/${u.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
      setNotice(`${u.fullName} is now ${status}.`)
      await load()
    } catch (err) {
      setError(msg(err))
    }
  }

  async function resetPw(u: UserRow) {
    if (!window.confirm(`Reset the password of ${u.fullName}? A new temporary password will be created.`)) return
    try {
      const res = await api<{ temporaryPassword: string }>(`/users/${u.id}/reset-password`, { method: 'POST' })
      setNotice(`Temporary password for ${u.fullName}: ${res.temporaryPassword} (copy it now). They must change it at next sign-in.`)
    } catch (err) {
      setError(msg(err))
    }
  }

  function closeDelete() {
    setDeleting(null)
    setDeletePw('')
    setDeleteError('')
  }

  async function confirmDelete(e: FormEvent) {
    e.preventDefault()
    if (!deleting) return
    setDeleteError('')
    setDeleteBusy(true)
    try {
      await api(`/users/${deleting.id}/delete`, { method: 'POST', body: JSON.stringify({ password: deletePw }) })
      setNotice(`The account of ${deleting.fullName} was deleted.`)
      closeDelete()
      await load()
    } catch (err) {
      setDeleteError(msg(err))
    } finally {
      setDeleteBusy(false)
    }
  }

  const input = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:ring-2 focus:ring-brand'
  const label = 'mb-1 block text-xs font-bold uppercase tracking-wide text-brand'
  const idLabel = form.role === 'instructor' || form.role === 'admin_dean' ? 'Employee ID' : 'Student ID'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">User Management</h2>
          <p className="text-sm text-slate-600">Register accounts, reset passwords, switch accounts on or off, and delete test or mistaken accounts.</p>
        </div>
        <button
          onClick={() => {
            setShowForm((s) => !s)
            setFormError('')
          }}
          className="rounded-full bg-accent px-5 py-2 text-sm font-bold text-slate-900 shadow hover:brightness-95"
        >
          {showForm ? 'Close' : 'Register user'}
        </button>
      </div>

      {notice && (
        <div className="flex items-start justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="ml-4 font-bold">&times;</button>
        </div>
      )}
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-danger">{error}</div>}

      {showForm && (
        <form onSubmit={onCreate} className="rounded-2xl bg-white p-6 shadow">
          <h3 className="mb-4 text-lg font-extrabold text-brand">Register a new user</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={label}>Role</label>
              <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                {CREATABLE.map((r) => (
                  <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>{idLabel}</label>
              <input className={input} value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} required />
            </div>
            <div>
              <label className={label}>Full name</label>
              <input className={input} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            </div>
            <div>
              <label className={label}>Email</label>
              <input type="email" className={input} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div className="md:col-span-2">
              <label className={label}>Temporary password</label>
              <div className="flex gap-2">
                <input className={input} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, password: randomPassword() })}
                  className="shrink-0 rounded-lg border border-brand px-4 text-sm font-bold text-brand hover:bg-brand hover:text-white"
                >
                  Generate
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-500">Copy it before saving. It is not shown again.</p>
            </div>
          </div>
          {formError && <p className="mt-4 text-sm font-semibold text-danger">{formError}</p>}
          <div className="mt-5 flex gap-3">
            <button type="submit" disabled={busy} className="rounded-lg bg-brand px-6 py-2.5 font-bold text-white disabled:opacity-60">
              {busy ? 'Creating...' : 'Create account'}
            </button>
            <button type="button" onClick={() => { setShowForm(false); setForm(EMPTY); setFormError('') }} className="rounded-lg px-4 py-2.5 text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl bg-white p-6 shadow">
        <div className="mb-4 flex flex-wrap gap-3">
          <input
            className={`${input} max-w-xs`}
            placeholder="Search name, ID or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className={`${input} max-w-[14rem]`} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'all' | Role)}>
            <option value="all">All roles</option>
            {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
              <option key={r} value={r}>{ROLE_LABEL[r]}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-4">ID</th>
                  <th className="pr-4">Name</th>
                  <th className="pr-4">Email</th>
                  <th className="pr-4">Role</th>
                  <th className="pr-4">Status</th>
                  <th className="pr-4">Created</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id} className="border-b border-slate-100">
                    <td className="py-3 pr-4 font-semibold">{u.studentId}</td>
                    <td className="pr-4">{u.fullName}</td>
                    <td className="pr-4 text-slate-600">{u.email}</td>
                    <td className="pr-4">{ROLE_LABEL[u.role]}</td>
                    <td className="pr-4">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${u.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="pr-4 text-slate-500">{new Date(u.createdAt).toLocaleDateString()}</td>
                    <td className="text-right">
                      {MANAGEABLE.has(u.role) ? (
                        <div className="flex flex-wrap justify-end gap-2">
                          <button onClick={() => resetPw(u)} className="rounded-lg border border-brand px-3 py-1 text-xs font-bold text-brand hover:bg-brand hover:text-white">
                            Reset password
                          </button>
                          <button onClick={() => toggle(u)} className={`rounded-lg px-3 py-1 text-xs font-bold text-white ${u.status === 'active' ? 'bg-slate-700' : 'bg-brand'}`}>
                            {u.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                          <button onClick={() => setDeleting(u)} className="rounded-lg bg-danger px-3 py-1 text-xs font-bold text-white">
                            Delete
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">&mdash;</span>
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">No users match.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deleting && (
        <Modal title="Delete account" onClose={closeDelete}>
          <form onSubmit={confirmDelete} className="space-y-4">
            <p className="text-slate-700">
              You are about to permanently delete the account of <span className="font-extrabold">{deleting.fullName}</span> ({deleting.studentId}).
              This cannot be undone.
            </p>
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Accounts that created or reviewed projects, or recorded expenses, cannot be deleted. Deactivate those instead.
            </p>
            <div>
              <label className="mb-1 block text-sm font-bold text-slate-800">Enter your password to confirm</label>
              <input
                type="password"
                className={input}
                value={deletePw}
                onChange={(e) => setDeletePw(e.target.value)}
                autoComplete="current-password"
                autoFocus
                required
              />
            </div>
            {deleteError && <p className="text-sm font-semibold text-danger">{deleteError}</p>}
            <div className="flex gap-3">
              <button type="submit" disabled={deleteBusy} className="rounded-lg bg-danger px-6 py-2.5 font-bold text-white disabled:opacity-60">
                {deleteBusy ? 'Deleting...' : 'Delete permanently'}
              </button>
              <button type="button" onClick={closeDelete} className="rounded-lg px-4 py-2.5 text-slate-600 hover:bg-slate-100">
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
