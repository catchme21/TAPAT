import { useAuth } from '../auth/AuthContext'
import { ROLE_LABEL } from '../auth/roles'

export function Overview() {
  const { user } = useAuth()
  if (!user) return null
  return (
    <div className="rounded-2xl bg-white p-6 shadow">
      <p className="text-sm text-slate-500">Signed in as</p>
      <h2 className="text-2xl font-extrabold text-slate-900">{user.fullName}</h2>
      <p className="font-semibold text-brand">{ROLE_LABEL[user.role]}</p>
      <p className="mt-4 text-slate-600">The dashboard modules are being built one by one. This is the working shell.</p>
    </div>
  )
}

export function Placeholder({ title }: { title: string }) {
  return (
    <div className="rounded-2xl bg-white p-6 shadow">
      <h2 className="text-xl font-extrabold text-slate-900">{title}</h2>
      <p className="mt-2 text-slate-600">This module is coming soon.</p>
    </div>
  )
}
