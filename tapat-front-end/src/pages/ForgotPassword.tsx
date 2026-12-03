import { Link } from 'react-router-dom'
import AuthBackground from '../components/AuthBackground'

export default function ForgotPassword() {
  return (
    <AuthBackground>
      <h2 className="mt-6 text-xl font-extrabold text-brand">Forgot password?</h2>
      <p className="mt-3 max-w-sm text-center text-sm text-brand">
        Password reset by email is being built next. For now, ask your System Administrator or Dean to reset your password.
      </p>
      <Link to="/welcome" className="mt-6 rounded-full bg-accent px-6 py-2 font-bold text-slate-900 shadow">
        Back to sign in
      </Link>
    </AuthBackground>
  )
}

