import { useEffect, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import ConfirmDialog from '../components/ConfirmDialog'
import Modal from '../components/Modal'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { currentSchoolYear, errMsg, peso } from '../lib/projects'

interface YearSummary {
  schoolYear: string
  managed: boolean
  feePerStudent: number | null
  carryIn: number
  collected: number
  adjustments: number
  total: number
  disbursed: number
  approvedToProjects: number
  remaining: number
  paidCount: number
  dueCount: number
}

interface Due {
  id: number
  studentCode: string
  studentName: string
  amount: number
  status: 'unpaid' | 'paid'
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

const nextYear = (l: string) => {
  const m = /^(\d{4})-(\d{4})$/.exec(l)
  return m ? `${Number(m[1]) + 1}-${Number(m[2]) + 1}` : currentSchoolYear()
}

function NewYearForm({ defaultLabel, onClose, onSaved }: { defaultLabel: string; onClose: () => void; onSaved: (label: string) => void }) {
  const [schoolYear, setSchoolYear] = useState(defaultLabel)
  const [fee, setFee] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api('/saf/years', { method: 'POST', body: JSON.stringify({ schoolYear: schoolYear.trim(), feePerStudent: Number(fee) }) })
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
          A school year has two semesters (1st and 2nd). Every active student will be charged the SAF contribution below, and the balance left from the previous school year is carried into this one.
        </p>
        <div>
          <label className={label}>School Year</label>
          <input className={input} value={schoolYear} onChange={(e) => setSchoolYear(e.target.value)} placeholder="2027-2028" required />
        </div>
        <div>
          <label className={label}>SAF contribution per student (&#8369;)</label>
          <input type="number" min="0" step="0.01" className={input} value={fee} onChange={(e) => setFee(e.target.value)} required />
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
          {busy ? 'Creating...' : 'Create School Year'}
        </button>
      </form>
    </Modal>
  )
}

function FeeForm({ year, onClose, onSaved }: { year: YearSummary; onClose: () => void; onSaved: () => void }) {
  const [fee, setFee] = useState(String(year.feePerStudent ?? ''))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api(`/saf/years/${year.schoolYear}`, { method: 'PATCH', body: JSON.stringify({ feePerStudent: Number(fee) }) })
      onSaved()
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`SAF contribution, SY ${year.schoolYear}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">The new amount applies to students who have not paid yet. Payments already recorded keep their amount.</p>
        <div>
          <label className={label}>Contribution per student (&#8369;)</label>
          <input type="number" min="0" step="0.01" className={input} value={fee} onChange={(e) => setFee(e.target.value)} required />
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
          {busy ? 'Saving...' : 'Save'}
        </button>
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
          {Number.isFinite(delta) && delta !== 0 && (
            <p className="mt-1 text-xs text-slate-500">Adjustment to record: {delta > 0 ? '+' : ''}{peso(delta)}</p>
          )}
        </div>
        <div>
          <label className={label}>Reason (required)</label>
          <input className={input} value={reason} onChange={(e) => setReason(e.target.value)} required />
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
          {busy ? 'Saving...' : 'Save adjustment'}
        </button>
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
  const [filter, setFilter] = useState<'all' | 'unpaid' | 'paid'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState<'new' | 'fee' | 'adjust' | null>(null)
  const [toggle, setToggle] = useState<Due | null>(null)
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
      if (filter !== 'all') qs.set('status', filter)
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
  }, [selected, managed, search, filter, tick])

  if (!user) return null
  if (user.role !== 'officer') return <Navigate to="/app" replace />

  const refresh = () => setTick((t) => t + 1)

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

  const latest = years.find((y) => y.managed)?.schoolYear
  const defaultNew = latest ? nextYear(latest) : currentSchoolYear()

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
          <p className="text-slate-500">School years, student SAF contributions and the SAF allocation</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {years.length > 0 && (
            <select value={selected} onChange={(e) => setSelected(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold">
              {years.map((y) => (
                <option key={y.schoolYear} value={y.schoolYear}>SY {y.schoolYear}{y.managed ? '' : ' (not set up)'}</option>
              ))}
            </select>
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
          <p className="text-sm text-amber-900">
            SY {current.schoolYear} has projects but no SAF set up. Create it as a school year to charge students and track the allocation.
          </p>
          <button onClick={() => setModal('new')} className="mt-3 rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white">Set up a school year</button>
        </div>
      )}

      {current && current.managed && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ['Carried in from last school year', peso(current.carryIn), 'The balance left last year'],
              ['Collected from students', peso(current.collected), `${current.paidCount} of ${current.dueCount} students paid`],
              ['Officer adjustments', peso(current.adjustments), 'Recorded with a reason'],
            ].map(([k, v, s]) => (
              <div key={k} className="rounded-2xl bg-white p-5 shadow">
                <div className="text-xs font-bold tracking-wide text-slate-500">{k.toUpperCase()}</div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900">{v}</div>
                <div className="text-xs text-slate-500">{s}</div>
              </div>
            ))}
            <div className="rounded-2xl bg-[#0b3522] p-5 text-white shadow">
              <div className="text-xs font-bold tracking-wide text-emerald-200">TOTAL SAF ALLOCATION</div>
              <div className="mt-1 text-3xl font-extrabold">{peso(current.total)}</div>
              <div className="mt-2 flex gap-4 text-xs font-bold">
                <button onClick={() => setModal('adjust')} className="text-accent hover:underline">Edit allocation</button>
                <button onClick={() => setModal('fee')} className="text-accent hover:underline">Contribution: {peso(current.feePerStudent)}</button>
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
              <div className="flex gap-2">
                {(['all', 'unpaid', 'paid'] as const).map((f) => (
                  <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-2 text-sm font-bold ${filter === f ? 'bg-slate-900 text-white' : 'bg-[#e4eef8] text-slate-700'}`}>
                    {f === 'all' ? 'All' : f === 'paid' ? 'Paid' : 'Unpaid'}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-4">ID</th>
                    <th className="pr-4">Student</th>
                    <th className="pr-4">Amount</th>
                    <th className="pr-4">Status</th>
                    <th className="pr-4">Paid on</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dues.map((d) => (
                    <tr key={d.id} className="border-b border-slate-100">
                      <td className="py-3 pr-4 font-semibold">{d.studentCode}</td>
                      <td className="pr-4">{d.studentName}</td>
                      <td className="pr-4 font-semibold">{peso(d.amount)}</td>
                      <td className="pr-4">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${d.status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-yellow-200 text-amber-900'}`}>
                          {d.status === 'paid' ? 'Paid' : 'Unpaid'}
                        </span>
                      </td>
                      <td className="pr-4 text-slate-500">{d.paidAt ? new Date(d.paidAt).toLocaleDateString() : '\u2014'}</td>
                      <td className="text-right">
                        <button onClick={() => setToggle(d)} className={`rounded-lg px-3 py-1 text-xs font-bold text-white ${d.status === 'paid' ? 'bg-slate-600' : 'bg-brand'}`}>
                          {d.status === 'paid' ? 'Mark unpaid' : 'Mark paid'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {dues.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">No students match.</td>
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
            setNotice(`School year ${l} created. Students were notified of their SAF contribution.`)
            refresh()
          }}
        />
      )}
      {modal === 'fee' && current && (
        <FeeForm
          year={current}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null)
            setNotice('SAF contribution updated.')
            refresh()
          }}
        />
      )}
      {modal === 'adjust' && current && (
        <AdjustForm
          year={current}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null)
            setNotice('Allocation adjustment recorded.')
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
          <p className="font-bold text-slate-900">{toggle.studentName} ({toggle.studentCode})</p>
          <p className="text-sm text-slate-600">
            {toggle.status === 'paid'
              ? `This removes ${peso(toggle.amount)} from the SAF allocation of SY ${current.schoolYear} and notifies the student.`
              : `This adds ${peso(toggle.amount)} to the SAF allocation of SY ${current.schoolYear} and notifies the student.`}
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}
