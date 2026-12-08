import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import ExpenseForm from '../components/ExpenseForm'
import ProjectDetail from '../components/ProjectDetail'
import ProjectForm from '../components/ProjectForm'
import AttendanceForm from '../components/AttendanceForm'
import SafForm from '../components/SafForm'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import {
  currentSchoolYear,
  errMsg,
  peso,
  type ExpenseRow,
  type ProjectDetail as Detail,
  type ProjectStatus,
  type ProjectSummary,
  type SafSummary,
} from '../lib/projects'

type ModalState =
  | { type: 'create' }
  | { type: 'edit'; project: ProjectSummary; from?: number }
  | { type: 'expense'; projectId?: number; expense?: ExpenseRow; from?: number }
  | { type: 'detail'; id: number }
  | { type: 'saf' }
  | null

export default function Projects() {
  const { user } = useAuth()
  const role = user?.role
  const isAdmin = role === 'admin_dean'
  const isOfficer = role === 'officer'

  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [saf, setSaf] = useState<SafSummary | null>(null)
  const [sy, setSy] = useState(currentSchoolYear())
  const [filter, setFilter] = useState<'all' | ProjectStatus>('all')
  const [params] = useSearchParams()
  const openId = Number(params.get('open'))
  const [modal, setModal] = useState<ModalState>(openId ? { type: 'detail', id: openId } : null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attendance, setAttendance] = useState(false)

  const loadProjects = useCallback(async () => {
    try {
      setProjects(await api<ProjectSummary[]>('/projects'))
      setError('')
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadSaf = useCallback(async () => {
    try {
      setSaf(await api<SafSummary>(`/saf?schoolYear=${sy}`))
    } catch (e) {
      setError(errMsg(e))
    }
  }, [sy])

  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  useEffect(() => {
    void loadSaf()
  }, [loadSaf])

  const reload = () => {
    void loadProjects()
    void loadSaf()
  }

  if (!user || !role) return null

  const years = Array.from(new Set([currentSchoolYear(), sy, ...projects.map((p) => p.schoolYear)])).sort().reverse()
  const visible = filter === 'all' ? projects : projects.filter((p) => p.status === filter)
  const pending = projects.filter((p) => p.status === 'under_review')
  const approvedProjects = projects.filter((p) => p.status === 'ongoing' || p.status === 'completed')

  const tabs: { key: 'all' | ProjectStatus; label: string }[] = [
    { key: 'all', label: 'All Projects' },
    { key: 'ongoing', label: 'Ongoing' },
    { key: 'completed', label: 'Completed' },
    { key: 'under_review', label: 'Under Review' },
    ...(isAdmin || isOfficer ? [{ key: 'rejected' as const, label: 'Rejected' }] : []),
  ]

  const utilization = saf?.allocation ? Math.round(((saf.disbursed / saf.allocation) * 1000)) / 10 : null

  return (
    <div className="space-y-6">
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-danger">{error}</div>}

      <div className="rounded-2xl bg-white p-5 shadow">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">CCS Projects, Budgets &amp; Documentation</h2>
            <p className="text-sm text-slate-600">Full transparency on approved Student Activity Funds, expense receipts, and deliverable checklists</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-500">School year</label>
            <select value={sy} onChange={(e) => setSy(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm">
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <div className="rounded-xl bg-[#0b3522] p-4 text-white">
            <div className="text-xs text-emerald-200">Approved CCS SAF</div>
            <div className="text-2xl font-extrabold">{peso(saf?.allocation)}</div>
            {isAdmin && (
              <button onClick={() => setModal({ type: 'saf' })} className="mt-1 text-xs font-bold text-accent hover:underline">
                {saf?.allocation == null ? 'Set allocation' : 'Edit allocation'}
              </button>
            )}
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Approved to projects</div>
            <div className="text-2xl font-extrabold text-slate-900">{peso(saf?.approvedToProjects)}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Recorded expenses</div>
            <div className="text-2xl font-extrabold text-slate-900">{peso(saf?.disbursed)}</div>
            {utilization != null && <div className="text-xs text-orange-700">{utilization}% utilized</div>}
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Remaining balance</div>
            <div className="text-2xl font-extrabold text-slate-900">{peso(saf?.remainingBalance)}</div>
          </div>
        </div>
      </div>

      {isAdmin && (
        <div className="rounded-2xl border-2 border-accent bg-white p-5 shadow">
          <h3 className="text-lg font-extrabold text-slate-900">Pending Submissions ({pending.length})</h3>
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
                  <button onClick={() => setModal({ type: 'detail', id: p.id })} className="rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white">
                    Review
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {isOfficer && (
          <>
            <button onClick={() => setAttendance(true)} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-yellow-300 shadow hover:brightness-125">
              Upload Attendance
            </button>
            <button onClick={() => setModal({ type: 'create' })} className="rounded-full bg-accent px-5 py-2.5 text-sm font-bold text-slate-900 shadow hover:brightness-95">
              + Create Project
            </button>
            <button
              onClick={() => setModal({ type: 'expense' })}
              disabled={approvedProjects.length === 0}
              title={approvedProjects.length === 0 ? 'No approved projects yet' : undefined}
              className="rounded-full bg-[#0b3522] px-5 py-2.5 text-sm font-bold text-white shadow hover:brightness-110 disabled:opacity-50"
            >
              Record Expense
            </button>
          </>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setFilter(t.key)}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${filter === t.key ? 'bg-slate-900 text-white' : 'bg-[#e4eef8] text-slate-700'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-slate-500">Loading...</p>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-slate-500 shadow">No projects to show.</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {visible.map((p) => (
            <button
              key={p.id}
              onClick={() => setModal({ type: 'detail', id: p.id })}
              className="rounded-2xl bg-white p-5 text-left shadow transition hover:shadow-lg"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-brand">
                  <span>{p.semester} Sem &bull; SY {p.schoolYear}</span>
                  <StatusBadge status={p.status} />
                </div>
                <span className="rounded-full bg-yellow-200 px-3 py-0.5 text-[11px] font-bold text-slate-800">
                  TCS: {p.tcs == null ? '\u2014' : `${p.tcs.toFixed(1)}%`}
                </span>
              </div>
              <h3 className="mt-3 text-lg font-extrabold text-slate-900">{p.title}</h3>
              <p className="mt-1 line-clamp-2 text-sm text-slate-500">{p.description}</p>
              <div className="mt-4 flex items-end justify-between border-t border-slate-200 pt-3 text-sm">
                <div>
                  <div className="text-xs text-slate-500">{p.approvedBudget != null ? 'Approved' : 'Proposed'}</div>
                  <div className="font-extrabold text-slate-900">{peso(p.approvedBudget ?? p.proposedBudget)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Disbursed</div>
                  <div className="font-extrabold text-orange-700">{peso(p.disbursed)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Deliverables</div>
                  <div className="font-extrabold text-slate-900">{p.deliverablesDone} / {p.deliverablesTotal} Reqs</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {modal?.type === 'create' && (
        <ProjectForm
          isAdmin={isAdmin}
          onClose={() => setModal(null)}
          onSaved={() => {
            reload()
            setModal(null)
          }}
        />
      )}
      {modal?.type === 'edit' && (
        <ProjectForm
          project={modal.project}
          isAdmin={isAdmin}
          onClose={() => setModal(modal.from ? { type: 'detail', id: modal.from } : null)}
          onSaved={() => {
            reload()
            setModal(modal.from ? { type: 'detail', id: modal.from } : null)
          }}
        />
      )}
      {modal?.type === 'expense' && (
        <ExpenseForm
          projects={approvedProjects}
          projectId={modal.projectId}
          expense={modal.expense}
          onClose={() => setModal(modal.from ? { type: 'detail', id: modal.from } : null)}
          onSaved={() => {
            reload()
            setModal(modal.from ? { type: 'detail', id: modal.from } : null)
          }}
        />
      )}
      {attendance && <AttendanceForm projects={approvedProjects} onClose={() => setAttendance(false)} onSaved={reload} />}
      {modal?.type === 'saf' && (
        <SafForm
          schoolYear={sy}
          current={saf?.allocation ?? null}
          onClose={() => setModal(null)}
          onSaved={() => {
            reload()
            setModal(null)
          }}
        />
      )}
      {modal?.type === 'detail' && (
        <ProjectDetail
          id={modal.id}
          role={role}
          onClose={() => setModal(null)}
          onChanged={reload}
          onEdit={(d: Detail) => setModal({ type: 'edit', project: d, from: d.id })}
          onExpense={(d: Detail, e?: ExpenseRow) => setModal({ type: 'expense', projectId: d.id, expense: e, from: d.id })}
        />
      )}
    </div>
  )
}






