import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { timeAgo, type ActivityItem } from '../lib/overview'
import { errMsg } from '../lib/projects'

interface LedgerPage {
  items: ActivityItem[]
  hasMore: boolean
}

const TYPES = [
  ['all', 'All activity'],
  ['projects', 'Projects'],
  ['expenses', 'Expenses'],
  ['requirements', 'Requirements'],
  ['saf', 'SAF'],
] as const

const PAGE = 20
const fetchLedger = (type: string, offset: number) =>
  api<LedgerPage>(`/overview/ledger?type=${type}&limit=${PAGE}&offset=${offset}`)

export default function AuditTrail() {
  const [type, setType] = useState<string>('all')
  const [items, setItems] = useState<ActivityItem[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    fetchLedger(type, 0)
      .then((p) => {
        if (!live) return
        setItems(p.items)
        setHasMore(p.hasMore)
        setError('')
      })
      .catch((e) => live && setError(errMsg(e)))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [type])

  async function more() {
    setLoading(true)
    try {
      const p = await fetchLedger(type, items.length)
      setItems((prev) => [...prev, ...p.items])
      setHasMore(p.hasMore)
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white p-6 shadow">
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold tracking-wide text-emerald-900">
          ACCOUNTABILITY LEDGER
        </span>
        <h2 className="mt-3 text-2xl font-extrabold text-slate-900">System-Wide Audit Trail &amp; Activity Log</h2>
        <p className="text-slate-500">
          Every project submission, budget approval, expense entry and requirement change is timestamped and shows who did it.
        </p>
      </div>

      <div className="rounded-2xl bg-white p-6 shadow">
        <div className="mb-4 flex flex-wrap gap-2">
          {TYPES.map(([key, label]) => (
            <button
              key={key}
              onClick={() => {
                setLoading(true)
                setType(key)
              }}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${type === key ? 'bg-slate-900 text-white' : 'bg-[#e4eef8] text-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {error && <p className="mb-3 text-sm font-semibold text-danger">{error}</p>}
        {items.length === 0 && !loading && <p className="text-slate-500">No activity recorded yet.</p>}
        <div>
          {items.map((a) => (
            <div key={a.id} className="border-b border-slate-300 py-4 last:border-b-0">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-900">{a.label}</span>
              <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-extrabold text-slate-900">{a.text}</div>
                  <div className="text-sm text-slate-500">Actor: {a.by}</div>
                </div>
                <div className="text-sm text-slate-500" title={new Date(a.at).toLocaleString()}>{timeAgo(a.at)}</div>
              </div>
            </div>
          ))}
        </div>
        {loading && <p className="mt-3 text-slate-500">Loading...</p>}
        {hasMore && !loading && (
          <button onClick={more} className="mt-4 rounded-lg border border-brand px-5 py-2 text-sm font-bold text-brand hover:bg-brand hover:text-white">
            Load more
          </button>
        )}
      </div>
    </div>
  )
}
