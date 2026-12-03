import { Link, Navigate, useLocation } from 'react-router-dom'
import AuthBackground from '../components/AuthBackground'
import { useAuth } from '../auth/AuthContext'
import { PORTALS, type PortalId } from '../auth/roles'

export default function Welcome() {
  const { user } = useAuth()
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  if (user) return <Navigate to="/app" replace />

  return (
    <AuthBackground>
      <h2 className="text-xl font-extrabold text-brand">Welcome Back!</h2>
      {notice && (
        <p className="mt-4 rounded-lg bg-white/90 px-4 py-2 text-sm font-medium text-brand shadow">{notice}</p>
      )}
      <div className="mt-12 flex w-full max-w-xs flex-col gap-5">
        {(Object.keys(PORTALS) as PortalId[]).map((id) => (
          <Link
            key={id}
            to={`/signin/${id}`}
            className="rounded-full bg-accent py-3 text-center font-bold text-slate-900 shadow hover:brightness-95"
          >
            {PORTALS[id].label}
          </Link>
        ))}
      </div>
    </AuthBackground>
  )
}
