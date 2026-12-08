import { useState } from 'react'
import { downloadReport } from '../lib/download'
import { errMsg } from '../lib/projects'

const REPORTS = [
  ['projects', 'Projects & budget summary'],
  ['expenses', 'Expense ledger'],
  ['tcs', 'TCS summary'],
] as const

// The Dean's downloadable reports (CSV files that open in Excel).
export default function ReportsCard({ schoolYear }: { schoolYear: string }) {
  const [scope, setScope] = useState<'year' | 'all'>('year')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function get(kind: string) {
    setBusy(kind)
    setError('')
    try {
      await downloadReport(kind, scope === 'year' ? schoolYear : null)
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="rounded-2xl bg-white p-5 shadow">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-extrabold text-slate-900">Reports</h3>
          <p className="text-xs text-slate-500">Download as CSV files that open in Excel. Rejected projects are not included.</p>
        </div>
        <select value={scope} onChange={(e) => setScope(e.target.value as 'year' | 'all')} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm">
          <option value="year">School year {schoolYear}</option>
          <option value="all">All school years</option>
        </select>
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        {REPORTS.map(([kind, label]) => (
          <button
            key={kind}
            onClick={() => void get(kind)}
            disabled={busy !== null}
            className="rounded-lg border border-brand px-4 py-2 text-sm font-bold text-brand hover:bg-brand hover:text-white disabled:opacity-60"
          >
            {busy === kind ? 'Preparing...' : `Download: ${label}`}
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-danger">{error}</p>}
    </div>
  )
}
