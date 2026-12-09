import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { peso } from '../lib/projects'

interface Due {
  id: number
  schoolYear: string
  semester: '1st' | '2nd'
  amount: number
  status: 'unpaid' | 'paid' | 'cancelled'
  paidAt: string | null
  manual: boolean
  note: string | null
}

const PILL = {
  paid: 'bg-emerald-200 text-emerald-900',
  unpaid: 'bg-yellow-200 text-amber-900',
  cancelled: 'bg-slate-200 text-slate-600',
} as const

const LABEL = { paid: 'Paid', unpaid: 'Unpaid', cancelled: 'Cancelled' } as const

// The student's own SAF contribution record: one row per semester of each school year.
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
  const years = Array.from(new Set(dues.map((d) => d.schoolYear)))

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
      <p className="text-sm text-slate-500">
        Your Student Activity Fund contribution for each semester. Pay the CSC-CCS Officer before or after the semester starts, and the officer records it here.
      </p>
      {dues.length === 0 && <p className="mt-3 text-sm text-slate-500">No SAF contribution has been set for you yet.</p>}
      <div className="mt-3 space-y-4">
        {years.map((y) => (
          <div key={y}>
            <div className="mb-1 text-sm font-extrabold text-slate-700">SY {y}</div>
            <div className="space-y-2">
              {dues
                .filter((d) => d.schoolYear === y)
                .map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <div>
                      <div className="font-bold text-slate-900">{d.semester === '1st' ? '1st Semester' : '2nd Semester'}</div>
                      <div className="text-xs text-slate-500">
                        {d.status === 'paid' && d.paidAt ? `Paid on ${new Date(d.paidAt).toLocaleDateString()}` : d.status === 'cancelled' ? 'Cancelled' : 'Not paid yet'}
                        {d.manual ? ' \u2022 Added by the officer' : ''}
                      </div>
                      {d.note && <div className="text-xs italic text-slate-500">{d.status === 'cancelled' ? 'Reason' : 'Note'}: {d.note}</div>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`font-extrabold ${d.status === 'cancelled' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{peso(d.amount)}</span>
                      <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${PILL[d.status]}`}>{LABEL[d.status]}</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
