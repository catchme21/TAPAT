import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { errMsg } from '../lib/projects'

interface SecurityRow {
  id: number
  action: string
  success: boolean
  actorStudentId: string | null
  actorName: string | null
  ip: string | null
  details: Record<string, unknown> | null
  createdAt: string
}

const PAGE = 40
const fetchSecurity = (offset: number) => api<SecurityRow[]>(`/audit-logs?limit=${PAGE}&offset=${offset}`)

export default function SecurityLog() {
  const [rows, setRows] = useState<SecurityRow[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    fetchSecurity(0)
      .then((r) => {
        if (!live) return
        setRows(r)
        setHasMore(r.length === PAGE)
      })
      .catch((e) => live && setError(errMsg(e)))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [])

  async function more() {
    setLoading(true)
    try {
      const r = await fetchSecurity(rows.length)
      setRows((prev) => [...prev, ...r])
      setHasMore(r.length === PAGE)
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
          SECURITY LOG
        </span>
        <h2 className="mt-3 text-2xl font-extrabold text-slate-900">Sign-ins &amp; Account Activity</h2>
        <p className="text-slate-500">
          Sign-ins, failed attempts, account changes and password resets. Only the System Administrator can see this page.
        </p>
      </div>
      <div className="rounded-2xl bg-white p-6 shadow">
        {error && <p className="mb-3 text-sm font-semibold text-danger">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-4">Time</th>
                <th className="pr-4">Event</th>
                <th className="pr-4">Who</th>
                <th className="pr-4">IP</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="whitespace-nowrap py-2 pr-4 text-slate-500">{new Date(r.createdAt).toLocaleString()}</td>
                  <td className="pr-4 font-semibold">{r.action.replace(/_/g, ' ')}</td>
                  <td className="pr-4">{r.actorName ? `${r.actorName} (${r.actorStudentId})` : typeof r.details?.deletedActor === 'string' ? `${String(r.details.deletedActor)} (removed)` : '\u2014'}</td>
                  <td className="pr-4 text-slate-500">{r.ip ?? '\u2014'}</td>
                  <td>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${r.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                      {r.success ? 'ok' : 'failed'}
                    </span>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && !loading && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">No entries.</td>
                </tr>
              )}
            </tbody>
          </table>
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

