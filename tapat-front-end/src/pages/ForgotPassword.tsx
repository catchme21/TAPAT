import { Link } from 'react-router-dom'
import AuthSplit from '../components/AuthSplit'
import { BackIcon } from '../components/icons'

export default function ForgotPassword() {
  return (
    <AuthSplit>
      <Link to="/welcome" aria-label="Back" className="mb-10 w-fit text-slate-900">
        <BackIcon />
      </Link>
      <h2 className="text-3xl font-extrabold text-brand">Forgot password?</h2>
      <p className="mb-6 text-sm text-brand">Only an administrator can reset your password.</p>
      <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="font-bold">What to do</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Ask your System Administrator or the Dean to reset your password.</li>
          <li>They will give you a temporary password.</li>
          <li>Sign in with it. You will be asked to set your own password right away.</li>
        </ol>
      </div>
      <Link to="/welcome" className="mt-8 h-14 rounded-xl bg-brand text-center text-xl leading-[3.5rem] text-white hover:brightness-110">
        Back to sign in
      </Link>
    </AuthSplit>
  )
}
