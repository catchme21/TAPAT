import { Link, Navigate } from 'react-router-dom'
import AuthBackground from '../components/AuthBackground'
import { useAuth } from '../auth/AuthContext'

export default function Onboarding() {
  const { user } = useAuth()
  if (user) return <Navigate to="/app" replace />

  return (
    <AuthBackground large>
      <p className="mt-2 max-w-xl text-center text-2xl font-medium leading-snug text-brand">
        AI-Assisted Student Transparency and Accountability System
      </p>
      <p className="mt-20 text-center text-base leading-tight text-brand">
        Access. Transparency.
        <br />
        Accountability.
      </p>
      <Link
        to="/welcome"
        className="mt-4 w-full max-w-md rounded-3xl bg-accent py-4 text-center text-2xl font-bold text-slate-900 shadow hover:brightness-95"
      >
        Get Started
      </Link>
    </AuthBackground>
  )
}
