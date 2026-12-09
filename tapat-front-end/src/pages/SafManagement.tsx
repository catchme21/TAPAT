import { useEffect, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import ConfirmDialog from '../components/ConfirmDialog'
import Modal from '../components/Modal'
import StudentPicker from '../components/StudentPicker'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import type { StudentOption } from '../lib/participation'
import { currentSchoolYear, errMsg, peso } from '../lib/projects'

type Sem = '1st' | '2nd'

interface SemStats {
  collected: number
  paidCount: number
  dueCount: number
}

interface YearSummary {
  schoolYear: string
  managed: boolean
  fee1st: number | null
  fee2nd: number | null
  carryIn: number
  collected: number
  adjustments: number
  total: number
  disbursed: number
  approvedToProjects: number
  remaining: number
  paidCount: number
  dueCount: number
  semesters: { '1st': SemStats; '2nd': SemStats }
}

interface Due {
  id: number
  studentCode: string
  studentName: string
  semester: Sem
  amount: number
  status: 'unpaid' | 'paid' | 'cancelled'
  manual: boolean
  note: string | null
  paidAt: string | null
}

interface Adjustment {
  id: number
  delta: number
  reason: string
  by: string
  createdAt: string
}

const input = 'w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const label = 'mb-1 block text-lg font-extrabold text-slate-900'
const submitBtn = 'w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60'

const PILL = {
  paid: 'bg-emerald-100 text-emerald-800',
  unpaid: 'bg-yellow-200 text-amber-900',
  cancelled: 'bg-slate-200 text-slate-600',
} as const

const nextYear = (l: string) => {
  const m = /^(\d{4})-(\d{4})$/.exec(l)
  return m ? `${Number(m[1]) + 1}-${Number(m[2]) + 1}` : currentSchoolYear()
}

function NewYearForm({ defaultLabel, onClose, onSaved }: { defaultLabel: string; onClose: () => void; onSaved: (label: string) => void }) {
  const [schoolYear, setSchoolYear] = useState(defaultLabel)
  const [fee1, setFee1] = useState('')
  const [fee2, setFee2] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api('/saf/years', {
        method: 'POST',
        body: JSON.stringify({ schoolYear: schoolYear.trim(), fee1st: Number(fee1), fee2nd: Number(fee2 ?? fee1) }),
      })
      onSaved(schoolYear.trim())
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Create a New School Year" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Every active student is charged a SAF contribution for each semester. Students who register or enroll later are added one by one with a manual SAF citation. The balance left from the previous school year is carried into this one.
        </p>
        <div>
          <label className={label}>School Year</label>
          <input className={input} value={schoolYear} onChange={(e) => setSchoolYear(e.target.value)} placeholder="2027-2028" required />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>1st semester (&#8369;)</label>
            <input type="number" min="0" step="0.01" className={input} value={fee1} onChange={(e) => setFee1(e.target.value)} required />
          </div>
          <div>
            <label className={label}>2nd semester (&#8369;)</label>
            <input type="number" min="0" step="0.01" className={input} value={fee2 ?? fee1} onChange={(e) => setFee2(e.target.value)} required />
          </div>
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className={submitBtn}>{busy ? 'Creating...' : 'Create School Year'}</button>
      </form>
    </Modal>
  )
}

function FeeForm({ year, onClose, onSaved }: { year: YearSummary; onClose: () => void; onSaved: () => void }) {
  const [fee1, setFee1] = useState(String(year.fee1st ?? ''))
  const [fee2, setFee2] = useState(String(year.fee2nd ?? ''))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api(`/saf/years/${year.schoolYear}`, { method: 'PATCH', body: JSON.stringify({ fee1st: Number(fee1), fee2nd: Number(fee2) }) })
      onSaved()
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`SAF contributions, SY ${year.schoolYear}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">New amounts apply to contributions that are still unpaid. Paid ones and manual citations keep their amount.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>1st semester (&#8369;)</label>
            <input type="number" min="0" step="0.01" className={input} value={fee1} onChange={(e) => setFee1(e.target.value)} required />
          </div>
          <div>
            <label className={label}>2nd semester (&#8369;)</label>
            <input type="number" min="0" step="0.01" className={input} value={fee2} onChange={(e) => setFee2(e.target.value)} required />
          </div>
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className={submitBtn}>{busy ? 'Saving...' : 'Save'}</button>
      </form>
    </Modal>
  )
}

function AdjustForm({ year, onClose, onSaved }: { year: YearSummary; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(String(year.total))
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const delta = Number(amount) - year.total

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api(`/saf/years/${year.schoolYear}/adjust`, { method: 'POST', body: JSON.stringify({ amount: Number(amount), reason: reason.trim() }) })
      onSaved()
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Edit SAF allocation, SY ${year.schoolYear}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">
          The allocation is {peso(year.carryIn)} carried in + {peso(year.collected)} collected from students + {peso(year.adjustments)} adjustments = <b>{peso(year.total)}</b>.
          Setting a new total saves the difference as a recorded adjustment.
        </p>
        <div>
          <label className={label}>New total allocation (&#8369;)</label>
          <input type="number" min="0" step="0.01" className={input} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          {Number.isFinite(delta) && delta !== 0 && <p className="mt-1 text-xs text-slate-500">Adjustment to record: {delta > 0 ? '+' : ''}{peso(delta)}</p>}
        </div>
        <div>
          <label className={label}>Reason (required)</label>
          <input className={input} value={reason} onChange={(e) => setReason(e.target.value)} required />
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className={submitBtn}>{busy ? 'Saving...' : 'Save adjustment'}</button>
      </form>
    </Modal>
  )
}

function ManualForm({
  years,
  defaultYear,
  onClose,
  onSaved,
}: {
  years: string[]
  defaultYear: string
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [students, setStudents] = useState<StudentOption[]>([])
  const [studentCode, setStudentCode] = useState('')
  const [schoolYear, setSchoolYear] = useState(defaultYear)
  const [semester, setSemester] = useState<'1st' | '2nd' | 'both'>('1st')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<StudentOption[]>('/participation/students').then(setStudents).catch(() => undefined)
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!studentCode) return setError('Choose the student.')
    setBusy(true)
    try {
      const r = await api<{ student: string }>('/saf/dues', {
        method: 'POST',
        body: JSON.stringify({ studentCode, schoolYear, semester, amount: amount ? Number(amount) : undefined, reason: reason.trim() }),
      })
      onSaved(`SAF contribution added for ${r.student}. The student was notified.`)
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Manual SAF Citation" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Add a SAF contribution for one student, for example someone who registered in the system late or enrolled after the school year was opened. The student account must exist first.
        </p>
        <div>
          <label className={label}>Student</label>
          <StudentPicker students={students} value={studentCode} onChange={setStudentCode} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>School Year</label>
            <select className={input} value={schoolYear} onChange={(e) => setSchoolYear(e.target.value)}>
              {years.map((y) => (
                <option key={y} value={y}>SY {y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Semester</label>
            <select className={input} value={semester} onChange={(e) => setSemester(e.target.value as '1st' | '2nd' | 'both')}>
              <option value="1st">1st semester</option>
              <option value="2nd">2nd semester</option>
              <option value="both">Both semesters</option>
            </select>
          </div>
        </div>
        <div>
          <label className={label}>Amount per semester (&#8369;, optional)</label>
          <input type="number" min="1" step="0.01" className={input} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Leave empty to use the semester contribution" />
        </div>
        <div>
          <label className={label}>Reason (required)</label>
          <input className={input} value={reason} onChange={(e) => setReason(e.target.value)} required />
          <div className="mt-2 flex flex-wrap gap-2">
            {['Late registration to the system', 'Late enrolment after the school year started'].map((r) => (
              <button type="button" key={r} onClick={() => setReason(r)} className="rounded-full border border-brand px-3 py-1 text-xs font-bold text-brand hover:bg-brand hover:text-white">
                {r}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className={submitBtn}>{busy ? 'Saving...' : 'Add SAF Contribution'}</button>
      </form>
    </Modal>
  )
}

export default function SafManagement() {
  const { user } = useAuth()
  const [years, setYears] = useState<YearSummary[]>([])
  const [selected, setSelected] = useState('')
  const [dues, setDues] = useState<Due[]>([])
  const [adjustments, setAdjustments] = useState<Adjustment[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'unpaid' | 'paid' | 'cancelled'>('all')
  const [sem, setSem] = useState<'all' | Sem>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState<'new' | 'fee' | 'adjust' | 'manual' | null>(null)
  const [toggle, setToggle] = useState<Due | null>(null)
  const [cancelling, setCancelling] = useState<Due | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    api<YearSummary[]>('/saf/years')
      .then((ys) => {
        if (!live) return
        setYears(ys)
        setSelected((cur) => (cur && ys.some((y) => y.schoolYear === cur) ? cur : (ys.find((y) => y.managed)?.schoolYear ?? ys[0]?.schoolYear ?? '')))
        setError('')
      })
      .catch((e) => live && setError(errMsg(e)))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [tick])

  const current = years.find((y) => y.schoolYear === selected)
  const managed = current?.managed ?? false

  useEffect(() => {
    if (!selected || !managed) {
      setDues([])
      setAdjustments([])
      return
    }
    let live = true
    const timer = setTimeout(() => {
      const qs = new URLSearchParams()
      if (search.trim()) qs.set('q', search.trim())
      if (status !== 'all') qs.set('status', status)
      if (sem !== 'all') qs.set('semester', sem)
      api<Due[]>(`/saf/years/${selected}/dues?${qs.toString()}`)
        .then((d) => live && setDues(d))
        .catch((e) => live && setError(errMsg(e)))
      api<Adjustment[]>(`/saf/years/${selected}/adjustments`)
        .then((a) => live && setAdjustments(a))
        .catch(() => undefined)
    }, 250)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [selected, managed, search, status, sem, tick])

  if (!user) return null
  if (user.role !== 'officer') return <Navigate to="/app" replace />

  const refresh = () => setTick((t) => t + 1)
  const semName = (s: Sem) => (s === '1st' ? '1st semester' : '2nd semester')

  async function confirmToggle() {
    if (!toggle) return
    setBusy(true)
    try {
      await api(`/saf/dues/${toggle.id}/status`, { method: 'POST', body: JSON.stringify({ status: toggle.status === 'paid' ? 'unpaid' : 'paid' }) })
      setNotice(toggle.status === 'paid' ? `${toggle.studentName} was marked unpaid.` : `Payment of ${toggle.studentName} recorded.`)
      setToggle(null)
      refresh()
    } catch (e) {
      setError(errMsg(e))
      setToggle(null)
    } finally {
      setBusy(false)
    }
  }

  async function confirmCancel() {
    if (!cancelling) return
    setBusy(true)
    try {
      await api(`/saf/dues/${cancelling.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: cancelReason.trim() }) })
      setNotice(`The ${semName(cancelling.semester)} contribution of ${cancelling.studentName} was cancelled.`)
      setCancelling(null)
      setCancelReason('')
      refresh()
    } catch (e) {
      setError(errMsg(e))
      setCancelling(null)
    } finally {
      setBusy(false)
    }
  }

  const latest = years.find((y) => y.managed)?.schoolYear
  const defaultNew = latest ? nextYear(latest) : currentSchoolYear()
  const managedYears = years.filter((y) => y.managed).map((y) => y.schoolYear)

  return (
    <div className="space-y-6">
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-danger">{error}</div>}
      {notice && (
        <div className="flex items-start justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="ml-4 font-bold">&times;</button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-6 shadow">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">SAF Management</h2>
          <p className="text-slate-500">School years, SAF contributions per semester, and the SAF allocation</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {years.length > 0 && (
            <select value={selected} onChange={(e) => setSelected(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold">
              {years.map((y) => (
                <option key={y.schoolYear} value={y.schoolYear}>SY {y.schoolYear}{y.managed ? '' : ' (not set up)'}</option>
              ))}
            </select>
          )}
          {managedYears.length > 0 && (
            <button onClick={() => setModal('manual')} className="rounded-full border-2 border-brand px-5 py-2 text-sm font-bold text-brand hover:bg-brand hover:text-white">
              Manual SAF Citation
            </button>
          )}
          <button onClick={() => setModal('new')} className="rounded-full bg-accent px-5 py-2.5 text-sm font-bold text-slate-900 shadow hover:brightness-95">
            + New School Year
          </button>
        </div>
      </div>

      {loading && <p className="text-slate-500">Loading...</p>}
      {!loading && years.length === 0 && (
        <p className="rounded-2xl bg-white p-6 text-slate-500 shadow">No school year yet. Create the first one to start collecting SAF from students.</p>
      )}

      {current && !current.managed && (
        <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-5">
          <p className="text-sm text-amber-900">SY {current.schoolYear} has projects but no SAF set up. Create it as a school year to charge students and track the allocation.</p>
          <button onClick={() => setModal('new')} className="mt-3 rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white">Set up this school year</button>
        </div>
      )}

      {current && current.managed && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 shadow">
              <div className="text-xs font-bold tracking-wide text-slate-500">CARRIED IN FROM LAST SCHOOL YEAR</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">{peso(current.carryIn)}</div>
              <div className="text-xs text-slate-500">The balance left last year</div>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow">
              <div className="text-xs font-bold tracking-wide text-slate-500">COLLECTED FROM STUDENTS</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">{peso(current.collected)}</div>
              <div className="text-xs text-slate-500">
                1st sem: {peso(current.semesters['1st'].collected)} ({current.semesters['1st'].paidCount}/{current.semesters['1st'].dueCount} paid)
                {' \u2022 '}
                2nd sem: {peso(current.semesters['2nd'].collected)} ({current.semesters['2nd'].paidCount}/{current.semesters['2nd'].dueCount} paid)
              </div>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow">
              <div className="text-xs font-bold tracking-wide text-slate-500">OFFICER ADJUSTMENTS</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">{peso(current.adjustments)}</div>
              <div className="text-xs text-slate-500">Recorded with a reason</div>
            </div>
            <div className="rounded-2xl bg-[#0b3522] p-5 text-white shadow">
              <div className="text-xs font-bold tracking-wide text-emerald-200">TOTAL SAF ALLOCATION</div>
              <div className="mt-1 text-3xl font-extrabold">{peso(current.total)}</div>
              <div className="mt-2 flex flex-wrap gap-4 text-xs font-bold">
                <button onClick={() => setModal('adjust')} className="text-accent hover:underline">Edit allocation</button>
                <button onClick={() => setModal('fee')} className="text-accent hover:underline">
                  Contributions: {peso(current.fee1st)} / {peso(current.fee2nd)}
                </button>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow">
              <div className="text-xs font-bold tracking-wide text-slate-500">RECORDED EXPENSES</div>
              <div className="mt-1 text-2xl font-extrabold text-orange-700">{peso(current.disbursed)}</div>
              <div className="text-xs text-slate-500">Approved to projects: {peso(current.approvedToProjects)}</div>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow">
              <div className="text-xs font-bold tracking-wide text-slate-500">REMAINING BALANCE</div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-700">{peso(current.remaining)}</div>
              <div className="text-xs text-slate-500">Carries into the next school year</div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow">
            <h3 className="text-xl font-extrabold text-slate-900">Student SAF contributions</h3>
            <div className="mt-3 flex flex-wrap gap-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search a student's name or ID"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(['all', '1st', '2nd'] as const).map((s) => (
                <button key={s} onClick={() => setSem(s)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${sem === s ? 'bg-brand text-white' : 'bg-[#e4eef8] text-slate-700'}`}>
                  {s === 'all' ? 'Both semesters' : s === '1st' ? '1st semester' : '2nd semester'}
                </button>
              ))}
              <span className="mx-1 self-center text-slate-300">|</span>
              {(['all', 'unpaid', 'paid', 'cancelled'] as const).map((f) => (
                <button key={f} onClick={() => setStatus(f)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${status === f ? 'bg-slate-900 text-white' : 'bg-[#e4eef8] text-slate-700'}`}>
                  {f === 'all' ? 'All' : f === 'paid' ? 'Paid' : f === 'unpaid' ? 'Unpaid' : 'Cancelled'}
                </button>
              ))}
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-4">ID</th>
                    <th className="pr-4">Student</th>
                    <th className="pr-4">Semester</th>
                    <th className="pr-4">Amount</th>
                    <th className="pr-4">Status</th>
                    <th className="pr-4">Note</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dues.map((d) => (
                    <tr key={d.id} className="border-b border-slate-100">
                      <td className="py-3 pr-4 font-semibold">{d.studentCode}</td>
                      <td className="pr-4">{d.studentName}</td>
                      <td className="pr-4">{d.semester === '1st' ? '1st' : '2nd'}</td>
                      <td className="pr-4 font-semibold">{peso(d.amount)}</td>
                      <td className="pr-4">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${PILL[d.status]}`}>
                          {d.status === 'paid' ? 'Paid' : d.status === 'unpaid' ? 'Unpaid' : 'Cancelled'}
                        </span>
                        {d.status === 'paid' && d.paidAt && <div className="text-[10px] text-slate-400">{new Date(d.paidAt).toLocaleDateString()}</div>}
                      </td>
                      <td className="pr-4 text-xs text-slate-500">
                        {d.manual && <span className="mr-1 rounded bg-sky-100 px-1.5 py-0.5 font-bold text-sky-900">MANUAL</span>}
                        {d.note}
                      </td>
                      <td className="text-right">
                        {d.status !== 'cancelled' ? (
                          <div className="flex flex-wrap justify-end gap-2">
                            <button onClick={() => setToggle(d)} className={`rounded-lg px-3 py-1 text-xs font-bold text-white ${d.status === 'paid' ? 'bg-slate-600' : 'bg-brand'}`}>
                              {d.status === 'paid' ? 'Mark unpaid' : 'Mark paid'}
                            </button>
                            {d.status === 'unpaid' && (
                              <button onClick={() => setCancelling(d)} className="rounded-lg border border-danger px-3 py-1 text-xs font-bold text-danger hover:bg-danger hover:text-white">
                                Cancel
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">&mdash;</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {dues.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">No contributions match.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow">
            <h3 className="text-xl font-extrabold text-slate-900">Allocation adjustments</h3>
            {adjustments.length === 0 && <p className="mt-2 text-sm text-slate-500">No manual adjustments for this school year.</p>}
            <div className="mt-2 space-y-2">
              {adjustments.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                  <div>
                    <div className="font-bold text-slate-900">{a.reason}</div>
                    <div className="text-xs text-slate-500">{a.by}, {new Date(a.createdAt).toLocaleString()}</div>
                  </div>
                  <div className={`font-extrabold ${a.delta >= 0 ? 'text-emerald-700' : 'text-danger'}`}>{a.delta >= 0 ? '+' : ''}{peso(a.delta)}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {modal === 'new' && (
        <NewYearForm
          defaultLabel={current && !current.managed ? current.schoolYear : defaultNew}
          onClose={() => setModal(null)}
          onSaved={(l) => {
            setModal(null)
            setSelected(l)
            setNotice(`School year ${l} created. Students were notified of their SAF contributions.`)
            refresh()
          }}
        />
      )}
      {modal === 'fee' && current && (
        <FeeForm year={current} onClose={() => setModal(null)} onSaved={() => { setModal(null); setNotice('SAF contributions updated.'); refresh() }} />
      )}
      {modal === 'adjust' && current && (
        <AdjustForm year={current} onClose={() => setModal(null)} onSaved={() => { setModal(null); setNotice('Allocation adjustment recorded.'); refresh() }} />
      )}
      {modal === 'manual' && (
        <ManualForm
          years={managedYears}
          defaultYear={current?.managed ? current.schoolYear : (managedYears[0] ?? '')}
          onClose={() => setModal(null)}
          onSaved={(m) => {
            setModal(null)
            setNotice(m)
            refresh()
          }}
        />
      )}

      {toggle && current && (
        <ConfirmDialog
          title={toggle.status === 'paid' ? 'Mark as unpaid?' : 'Record this payment?'}
          confirmLabel={toggle.status === 'paid' ? 'Yes, mark unpaid' : 'Yes, mark paid'}
          tone={toggle.status === 'paid' ? 'danger' : 'brand'}
          busy={busy}
          onCancel={() => setToggle(null)}
          onConfirm={() => void confirmToggle()}
        >
          <p className="font-bold text-slate-900">{toggle.studentName} ({toggle.studentCode}), {semName(toggle.semester)}</p>
          <p className="text-sm text-slate-600">
            {toggle.status === 'paid'
              ? `This removes ${peso(toggle.amount)} from the SAF allocation of SY ${current.schoolYear} and notifies the student.`
              : `This adds ${peso(toggle.amount)} to the SAF allocation of SY ${current.schoolYear} and notifies the student.`}
          </p>
        </ConfirmDialog>
      )}

      {cancelling && (
        <ConfirmDialog
          title="Cancel this contribution?"
          confirmLabel="Yes, cancel it"
          tone="danger"
          busy={busy}
          confirmDisabled={!cancelReason.trim()}
          onCancel={() => {
            setCancelling(null)
            setCancelReason('')
          }}
          onConfirm={() => void confirmCancel()}
        >
          <p className="font-bold text-slate-900">{cancelling.studentName} ({cancelling.studentCode}), {semName(cancelling.semester)}, {peso(cancelling.amount)}</p>
          <p className="text-sm text-slate-500">Use this for a contribution added by mistake or waived. It stays on record as cancelled and the student is notified.</p>
          <label className="block text-sm font-bold text-slate-800">Reason (required)</label>
          <input className="w-full rounded-lg border border-slate-300 px-3 py-2" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} autoFocus />
        </ConfirmDialog>
      )}
    </div>
  )
}
