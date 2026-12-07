import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useIdleLogout } from '../auth/useIdleLogout'
import { NAV, ROLE_LABEL } from '../auth/roles'
import AssistantPanel from '../components/AssistantPanel'
import { BellIcon, NAV_ICONS } from '../components/navIcons'

export default function AppShell() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [bellOpen, setBellOpen] = useState(false)
  const [logoOk, setLogoOk] = useState(true)
  const [aiOpen, setAiOpen] = useState(false)

  const onIdle = () => {
    navigate('/welcome', { replace: true, state: { notice: 'You were signed out after 15 minutes of inactivity.' } })
    logout()
  }
  useIdleLogout(!!user, onIdle)
  if (!user) return null

  const items = NAV[user.role]
  const current = items.find((i) => (i.to === '/app' ? pathname === '/app' : pathname.startsWith(i.to)))
  const title = pathname === '/app/password' ? 'Change Password' : (current?.label ?? 'Transparency Overview')
  const initials = user.fullName
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  const close = () => setOpen(false)
  const canAsk = user.role !== 'system_admin'

  function onLogout() {
    navigate('/welcome', { replace: true })
    logout()
  }

  return (
    <div className="flex min-h-screen">
      {open && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={close} />}

      {/* The panel sits outside the sidebar, because the sidebar uses a transform that would trap it. */}
      {aiOpen && canAsk && <AssistantPanel onClose={() => setAiOpen(false)} />}

      {/* Phones and tablets: a slide-in drawer. Laptops: fixed in place while the page scrolls. */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col overflow-y-auto bg-sidebar text-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:self-start lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
            {logoOk ? (
              <img src="/tapat-logo.png" alt="TAPAT" className="h-full w-full object-contain" onError={() => setLogoOk(false)} />
            ) : (
              <span className="text-2xl font-extrabold text-brand">T</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-3xl font-extrabold leading-none tracking-wider">TAPAT</div>
            <div className="mt-1 text-[10px] leading-tight text-emerald-300">Naga College Foundation, Inc. &bull; CCS</div>
          </div>
          <button onClick={close} aria-label="Close menu" className="text-3xl leading-none text-white/80 lg:hidden">
            &times;
          </button>
        </div>

        <div className="m-4 rounded-xl border border-emerald-700 bg-brand-dark p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-accent bg-brand text-lg font-bold text-accent">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="truncate font-bold">{user.fullName}</div>
              <div className="text-xs text-emerald-300">ID: {user.studentId}</div>
              <div className="text-xs text-white/70">{ROLE_LABEL[user.role]}</div>
            </div>
          </div>
          <NavLink to="/app/password" onClick={close} className="mt-3 block text-xs text-accent hover:underline">
            Change password
          </NavLink>
        </div>

        <div className="px-5 pb-2 text-xs font-semibold tracking-wide text-emerald-400">MAIN MODULES</div>
        <nav className="flex flex-1 flex-col gap-2 px-4 pb-4">
          {items.map((item) => {
            const Icon = NAV_ICONS[item.to]
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app'}
                onClick={close}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold ${
                    isActive ? 'border-accent bg-brand-dark text-white' : 'border-white/10 text-white/90 hover:bg-white/5'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={isActive ? 'text-accent' : 'text-white/90'}>{Icon ? <Icon /> : null}</span>
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>

        {canAsk && (
          <div className="sticky bottom-0 mt-auto bg-sidebar p-4">
            <button
              type="button"
              onClick={() => {
                setAiOpen(true)
                close()
              }}
              className="w-full rounded-xl bg-accent py-3 text-sm font-bold text-slate-900 shadow hover:brightness-95"
            >
              Ask TAPAT AI Assistant
            </button>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-start justify-between gap-3 bg-white px-4 py-3 shadow sm:px-8 sm:py-4">
          <div className="flex items-start gap-3">
            <button
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-slate-300 px-3 py-1 text-xl leading-none lg:hidden"
            >
              &#9776;
            </button>
            <div>
              <div className="text-xs text-slate-600 sm:text-sm">
                College of Computer Studies / <span className="font-bold text-slate-900">{title}</span>
              </div>
              <h1 className="text-base font-extrabold text-slate-900 sm:text-2xl">CCS Student Transparency &amp; Accountability Portal</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="relative">
              <button
                onClick={() => setBellOpen((o) => !o)}
                aria-label="Notifications"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-slate-800 hover:bg-sky-200"
              >
                <BellIcon />
              </button>
              {bellOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setBellOpen(false)} />
                  <div className="absolute right-0 top-12 z-40 w-72 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-xl">
                    <div className="font-extrabold text-slate-900">Notifications</div>
                    <p className="mt-1 text-slate-500">No notifications yet. They will appear here once the notifications module is built.</p>
                  </div>
                </>
              )}
            </div>
            <button onClick={onLogout} className="rounded-full bg-danger px-4 py-1.5 text-xs font-bold text-white">
              LOGOUT
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
