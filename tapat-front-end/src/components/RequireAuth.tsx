import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function RequireAuth() {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/welcome" replace state={{ from: location }} />
  // A temporary password only allows setting a new one.
  if (user.mustChangePassword && location.pathname !== '/app/password') {
    return <Navigate to="/app/password" replace />
  }
  return <Outlet />
}
