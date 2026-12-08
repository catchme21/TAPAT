import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { peso } from '../lib/projects'

interface Due {
  id: number
  schoolYear: string
  amount: number
  status: 'unpaid' | 'paid'
  paidAt: string | null
}

// The student's own SAF contribution record for each school year.
export default function MySafDues() {
  const [dues, setDues] = useState<Due[] | null>(null)

  useEffect(() => {
    let live = true
    api<Due[]>('/saf/my')
      .then((d) => live && setDues(d))
      .catch(() => live && setDues([]))
    return () => {
      live = false
    }
  }, [])

  if (dues === null) return null
  const unpaid = dues.filter((d) => d.status === 'unpaid')

  return (
    <div className="rounded-2xl bg-white p-6 shadow">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-extrabold text-slate-900">My SAF Contributions</h3>
        {unpaid.length > 0 && (
          <span className="rounded-lg bg-yellow-200 px-3 py-1 text-xs font-bold text-slate-900">
            {unpaid.length} unpaid &mdash; {peso(unpaid.reduce((s, d) => s + d.amount, 0))}
          </span>
        )}
      </div>
      <p className="text-sm text-slate-500">Your Student Activity Fund contribution for each school year. Pay the CSC-CCS Officer, who records it here.</p>
      {dues.length === 0 && <p className="mt-3 text-sm text-slate-500">No SAF contribution has been set for you yet.</p>}
      <div className="mt-3 space-y-2">
        {dues.map((d) => (
          <div key={d.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <div className="font-bold text-slate-900">SY {d.schoolYear}</div>
              <div className="text-xs text-slate-500">
                {d.status === 'paid' && d.paidAt ? `Paid on ${new Date(d.paidAt).toLocaleDateString()}` : 'Not paid yet'}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-extrabold text-slate-900">{peso(d.amount)}</span>
              <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${d.status === 'paid' ? 'bg-emerald-200 text-emerald-900' : 'bg-yellow-200 text-amber-900'}`}>
                {d.status === 'paid' ? 'Paid' : 'Unpaid'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
