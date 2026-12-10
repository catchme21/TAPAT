import { useEffect, useState, type FormEvent } from 'react'
import Modal from '../components/Modal'
import { api } from '../lib/api'
import { errMsg, peso } from '../lib/projects'

interface YearRow {
  schoolYear: string
  managed: boolean
  projects: number
  expenses: number
  attendanceRecords: number
  attendanceSheets: number
  penalties: number
  appeals: number
  evidenceFiles: number
  dues: number
  paidDues: number
  collected: number
  adjustments: number
}

const input = 'w-full rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-danger'

function DeleteYear({ year, onClose, onDeleted }: { year: YearRow; onClose: () => void; onDeleted: (label: string) => void }) {
  const [step, setStep] = useState<1 | 2>(1)
  const [understood, setUnderstood] = useState(false)
  const [typed, setTyped] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const lines = [
    [year.projects, 'projects'],
    [year.expenses, 'recorded expenses'],
    [year.attendanceRecords, 'attendance records'],
    [year.attendanceSheets, 'attendance sheets'],
    [year.penalties, 'citations linked to those projects'],
    [year.appeals, 'excuse appeals'],
    [year.evidenceFiles, 'evidence images'],
    [year.dues, `SAF contributions (${year.paidDues} paid, ${peso(year.collected)} collected)`],
    [year.adjustments, 'SAF allocation adjustments'],
  ] as [number, string][]
  const shown = lines.filter(([n]) => n > 0)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api(`/admin/school-years/${year.schoolYear}/delete`, { method: 'POST', body: JSON.stringify({ password, confirm: typed }) })
      onDeleted(year.schoolYear)
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={step === 1 ? `Delete SY ${year.schoolYear}?` : 'Final confirmation'} onClose={onClose}>
      {step === 1 ? (
        <div className="space-y-4">
          <div className="rounded-xl border-2 border-red-400 bg-red-50 p-4 text-sm text-red-900">
            <p className="font-extrabold">Warning: this permanently deletes the following and cannot be undone.</p>
            {shown.length === 0 ? (
              <p className="mt-2">This school year has no records besides its own entry.</p>
            ) : (
              <ul className="mt-2 list-disc space-y-0.5 pl-5">
                {shown.map(([n, text]) => (
                  <li key={text}><b>{n}</b> {text}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <p><b>What stays:</b> student and staff accounts, announcements, citations that are not linked to a project, and the audit log (which will record this deletion).</p>
            <p className="mt-1"><b>Side effect:</b> the balance carried into the following school year is recalculated.</p>
            <p className="mt-1">Take a backup first if there is any chance you need this data again.</p>
          </div>
          <label className="flex items-start gap-2 text-sm font-semibold text-slate-800">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-1 h-4 w-4 accent-[#a51111]" />
            I understand that this data will be lost for good.
          </label>
          <div className="flex justify-end gap-3">
            <button onClick={onClose} className="rounded-lg px-4 py-2.5 font-bold text-slate-600 hover:bg-slate-100">Cancel</button>
            <button disabled={!understood} onClick={() => setStep(2)} className="rounded-lg bg-danger px-6 py-2.5 font-bold text-white disabled:opacity-40">
              Continue
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-900">
            Last chance. SY {year.schoolYear} and everything listed before will be deleted as soon as you confirm.
          </p>
          <div>
            <label className="mb-1 block text-sm font-bold text-slate-800">Type <span className="rounded bg-slate-100 px-1 font-mono">{year.schoolYear}</span> to confirm</label>
            <input className={input} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-slate-800">Enter your password</label>
            <input type="password" className={input} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </div>
          {error && <p className="text-sm font-semibold text-danger">{error}</p>}
          <div className="flex justify-between gap-3">
            <button type="button" onClick={() => setStep(1)} className="rounded-lg px-4 py-2.5 font-bold text-slate-600 hover:bg-slate-100">Back</button>
            <button
              type="submit"
              disabled={busy || typed.trim() !== year.schoolYear || !password}
              className="rounded-lg bg-danger px-6 py-2.5 font-bold text-white disabled:opacity-40"
            >
              {busy ? 'Deleting...' : 'Delete permanently'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default function SchoolYears() {
  const [years, setYears] = useState<YearRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [target, setTarget] = useState<YearRow | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    api<YearRow[]>('/admin/school-years')
      .then((y) => {
        if (!live) return
        setYears(y)
        setError('')
      })
      .catch((e) => live && setError(errMsg(e)))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [tick])

  return (
    <div className="space-y-6">
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-danger">{error}</div>}
      {notice && (
        <div className="flex items-start justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="ml-4 font-bold">&times;</button>
        </div>
      )}

      <div className="rounded-2xl bg-white p-6 shadow">
        <h2 className="text-2xl font-extrabold text-slate-900">School Years</h2>
        <p className="text-slate-500">
          Remove test data, or a school year that was created by mistake. Deleting a school year removes its projects, expenses, attendance and SAF records for good, and asks you to confirm twice.
        </p>
      </div>

      <div className="rounded-2xl bg-white p-6 shadow">
        {loading && <p className="text-slate-500">Loading...</p>}
        {!loading && years.length === 0 && <p className="text-slate-500">No school year data.</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-4">School year</th>
                <th className="pr-4">Projects</th>
                <th className="pr-4">Expenses</th>
                <th className="pr-4">SAF contributions</th>
                <th className="pr-4">Attendance</th>
                <th className="pr-4">Citations</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {years.map((y) => (
                <tr key={y.schoolYear} className="border-b border-slate-100">
                  <td className="py-3 pr-4 font-extrabold">SY {y.schoolYear}</td>
                  <td className="pr-4">{y.projects}</td>
                  <td className="pr-4">{y.expenses}</td>
                  <td className="pr-4">
                    {y.dues} <span className="text-xs text-slate-500">({y.paidDues} paid, {peso(y.collected)})</span>
                  </td>
                  <td className="pr-4">{y.attendanceRecords}</td>
                  <td className="pr-4">{y.penalties}</td>
                  <td className="text-right">
                    <button onClick={() => setTarget(y)} className="rounded-lg bg-danger px-3 py-1 text-xs font-bold text-white">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {target && (
        <DeleteYear
          year={target}
          onClose={() => setTarget(null)}
          onDeleted={(l) => {
            setTarget(null)
            setNotice(`School year ${l} and its records were deleted.`)
            setTick((t) => t + 1)
          }}
        />
      )}
    </div>
  )
}
