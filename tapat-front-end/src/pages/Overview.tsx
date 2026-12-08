import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AnnouncementsCard from '../components/AnnouncementsCard'
import ReportsCard from '../components/ReportsCard'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { pct, timeAgo, type OverviewData } from '../lib/overview'
import { currentSchoolYear, errMsg, peso } from '../lib/projects'

function StatCard({ title, value, sub, subClass = 'text-slate-500' }: { title: string; value: string; sub?: string; subClass?: string }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow">
      <div className="text-sm font-bold tracking-wide text-slate-500">{title}</div>
      <div className="mt-2 text-3xl font-extrabold text-slate-900">{value}</div>
      {sub && <div className={`mt-1 text-xs ${subClass}`}>{sub}</div>}
    </div>
  )
}

function ScopeCard({ title, scope, sub, tone }: { title: string; scope: { done: number; total: number; percent: number | null }; sub: ReactNode; tone: string }) {
  return (
    <div className={`rounded-xl border p-4 ${tone}`}>
      <div className="flex items-center justify-between text-sm font-bold text-slate-800">
        <span>{title}</span>
        <span>{scope.done}/{scope.total}</span>
      </div>
      <div className="mt-2 text-4xl font-extrabold text-slate-900">{pct(scope.percent)}</div>
      <div className="mt-1 text-xs text-slate-600">{sub}</div>
    </div>
  )
}

export default function Overview() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [sy, setSy] = useState(currentSchoolYear())
  const [sem, setSem] = useState<'1st' | '2nd'>(() => (new Date().getMonth() >= 5 ? '1st' : '2nd'))
  const [data, setData] = useState<OverviewData | null>(null)
  const [error, setError] = useState('')
  const [inspect, setInspect] = useState(false)

  useEffect(() => {
    let live = true
    api<OverviewData>(`/overview?schoolYear=${sy}&semester=${sem}`)
      .then((d) => {
        if (live) {
          setData(d)
          setError('')
        }
      })
      .catch((e) => {
        if (live) setError(errMsg(e))
      })
    return () => {
      live = false
    }
  }, [sy, sem])

  if (!user) return null
  if (!data) {
    return error ? (
      <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-danger">{error}</div>
    ) : (
      <p className="text-slate-500">Loading...</p>
    )
  }

  const { saf, tcs } = data
  const isDean = user.role === 'admin_dean'
  const pending = data.projects.filter((p) => p.status === 'under_review')
  const years = Array.from(new Set([currentSchoolYear(), sy, ...data.projects.map((p) => p.schoolYear)])).sort().reverse()
  const utilization = saf.allocation ? Math.round((saf.disbursed / saf.allocation) * 1000) / 10 : null
  const shortSy = `${sy.slice(2, 4)}\u2013${sy.slice(7)}`
  const longSy = sy.replace('-', '\u2013')

  return (
    <div className="space-y-6">
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-danger">{error}</div>}

      <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
        <label className="font-bold text-slate-500">School year</label>
        <select value={sy} onChange={(e) => setSy(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1">
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <div className="flex overflow-hidden rounded-lg border border-slate-300">
          {(['1st', '2nd'] as const).map((s) => (
            <button key={s} onClick={() => setSem(s)} className={`px-3 py-1 font-bold ${sem === s ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}>
              {s} Sem
            </button>
          ))}
        </div>
      </div>

      {isDean && (
        <div className="rounded-2xl border-2 border-accent bg-white p-5 shadow">
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-slate-900">Dept. Administrator &amp; Dean Unified Oversight</span>
          <h3 className="mt-3 text-xl font-extrabold text-slate-900">Pending Project Submissions ({pending.length})</h3>
          {pending.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Nothing waiting for review.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {pending.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sky-50 px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-slate-500">{p.semester} Sem &bull; SY {p.schoolYear}</div>
                    <div className="font-extrabold text-slate-900">{p.title}</div>
                    <div className="text-sm text-slate-600">Proposed Budget: {peso(p.proposedBudget)}</div>
                  </div>
                  <button onClick={() => navigate(`/app/projects?open=${p.id}`)} className="rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white">
                    Review
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      
      {isDean && <ReportsCard schoolYear={sy} />}

      {/* Dashboard Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="APPROVED CCS SAF"
          value={peso(saf.allocation)}
          sub={`Academic Year ${longSy} Allocation`}
        />

        <StatCard
          title="RECORDED EXPENSES"
          value={peso(saf.disbursed)}
          sub={
            utilization != null
              ? `${utilization}% utilized with verified receipts`
              : 'No allocation set yet'
          }
          subClass="text-orange-700"
        />

        <StatCard
          title="REMAINING BALANCE"
          value={peso(saf.remainingBalance)}
          sub="Auto-reconciled with project ledger"
          subClass="text-emerald-700"
        />

        <div className="rounded-2xl bg-[#0b3522] p-5 text-white shadow">
          <div className="text-sm font-bold text-accent">
            Transparency Completeness Score (TCS)
          </div>
          <div className="mt-2 text-4xl font-extrabold">
            {pct(tcs.overall.percent)}
          </div>
          <div className="mt-1 text-xs text-emerald-300">
            {sem} Sem: {pct(tcs.semester.percent)} &bull; SY {shortSy}: {pct(tcs.schoolYear.percent)}
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <div className="rounded-2xl bg-white p-5 shadow">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">Transparency Completeness Score (TCS) Multi-Scope Tracker</h3>
                <p className="text-xs text-slate-500">Formula: (Completed Requirements / Total Requirements) &times; 100</p>
              </div>
              <button onClick={() => setInspect(true)} className="rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white">
                Inspect Full Audit Formula
              </button>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <ScopeCard title={`Per Semester (${sem} Sem)`} scope={tcs.semester} sub={`SY ${longSy}`} tone="border-emerald-700 bg-emerald-50" />
              <ScopeCard title="Per School Year" scope={tcs.schoolYear} sub={`SY ${longSy} Combined`} tone="border-orange-500 bg-orange-50" />
              <ScopeCard title="Overall Cumulative TCS" scope={tcs.overall} sub="All Recorded School Years" tone="border-slate-300 bg-sky-50" />
            </div>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">Departmental Projects &amp; Budget Allocation</h3>
                <p className="text-xs text-slate-500">Click any project row to inspect itemized receipts and TCS requirements</p>
              </div>
              <Link to="/app/projects" className="text-sm font-bold text-brand hover:underline">View All Projects</Link>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-3">Project &amp; Term</th>
                    <th className="pr-3">Status</th>
                    <th className="pr-3">Approved Budget</th>
                    <th className="pr-3">Spent</th>
                    <th>TCS Score</th>
                  </tr>
                </thead>
                <tbody>
                  {data.projects.map((p) => (
                    <tr key={p.id} onClick={() => navigate(`/app/projects?open=${p.id}`)} className="cursor-pointer border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-900">{p.title}</div>
                        <div className="text-xs text-slate-500">{p.semester} Sem &bull; SY {p.schoolYear}</div>
                      </td>
                      <td className="pr-3"><StatusBadge status={p.status} /></td>
                      <td className="pr-3 font-semibold">{peso(p.approvedBudget ?? p.proposedBudget)}</td>
                      <td className="pr-3 font-semibold">{peso(p.disbursed)}</td>
                      <td className="font-semibold">
                        {p.deliverablesDone}/{p.deliverablesTotal} ({p.tcs == null ? '\u2014' : `${Math.round(p.tcs)}%`})
                      </td>
                    </tr>
                  ))}
                  {data.projects.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">No projects yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <AnnouncementsCard />
          <div className="rounded-2xl bg-white p-5 shadow">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-extrabold text-slate-900">Recent Audit Trail</h3>
              <Link to="/app/audit" className="text-sm font-bold text-brand hover:underline">Full Log</Link>
            </div>
            <div className="mt-3 space-y-3">
              {data.activity.length === 0 && <p className="text-sm text-slate-500">No activity recorded yet.</p>}
              {data.activity.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-emerald-800">{a.label}</span>
                    <span className="font-normal text-slate-400">{timeAgo(a.at)}</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900">{a.text}</div>
                  <div className="text-xs text-slate-500">By: {a.by}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {inspect && (
        <Modal title="Transparency Completeness Score (TCS)" onClose={() => setInspect(false)} wide>
          <p className="mb-4 text-sm text-slate-500">
            Computed as (Completed Requirements &divide; Total Requirements) &times; 100 per Semester, per School Year, and Overall.
            Rejected projects are not counted.
          </p>
          <div className="space-y-3">
            {tcs.breakdown.map((b) => (
              <div key={b.label} className="flex items-center justify-between rounded-xl border border-slate-300 bg-[#e4eef8] px-4 py-3">
                <div>
                  <div className="font-extrabold text-slate-900">{b.label}</div>
                  <div className="text-xs text-slate-500">
                    {b.done} completed &divide; {b.total} total requirements &times; 100
                  </div>
                </div>
                <div className="text-3xl font-extrabold text-slate-900">{pct(b.percent)}</div>
              </div>
            ))}
          </div>

          <h4 className="mb-2 mt-6 text-sm font-extrabold tracking-wide text-slate-900">MISSING REQUIREMENTS (SY {sy})</h4>
          {tcs.missing.length === 0 ? (
            <p className="text-sm text-emerald-800">Every requirement is completed.</p>
          ) : (
            <div className="space-y-3">
              {tcs.missing.map((m) => (
                <div key={m.projectId} className="rounded-xl border border-amber-300 bg-amber-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{m.title}</span>
                    <button onClick={() => navigate(`/app/projects?open=${m.projectId}`)} className="text-xs font-bold text-brand hover:underline">Open</button>
                  </div>
                  <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
                    {m.items.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}


