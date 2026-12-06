import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { formatRange, isUpcoming, type Announcement } from '../lib/announcements'
import { today } from '../lib/projects'

// The Official CCS Announcements card on the Overview.
export default function AnnouncementsCard() {
  const [items, setItems] = useState<Announcement[] | null>(null)

  useEffect(() => {
    let live = true
    api<Announcement[]>('/announcements')
      .then((a) => live && setItems(a))
      .catch(() => live && setItems([]))
    return () => {
      live = false
    }
  }, [])

  const t = today()
  const upcoming = (items ?? []).filter((a) => isUpcoming(a, t))
  const shown = (upcoming.length ? upcoming : [...(items ?? [])].reverse()).slice(0, 3)

  return (
    <div className="rounded-2xl bg-white p-5 shadow">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-extrabold text-slate-900">Official CCS Announcements</h3>
        <Link to="/app/events" className="text-sm font-bold text-brand hover:underline">See All</Link>
      </div>
      <div className="mt-3 space-y-3">
        {items === null && <p className="text-sm text-slate-500">Loading...</p>}
        {items !== null && shown.length === 0 && <p className="text-sm text-slate-500">No announcements yet.</p>}
        {shown.map((a) => (
          <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-emerald-800">{formatRange(a.eventDate, a.endDate)}</div>
            <div className="mt-1 text-lg font-extrabold text-slate-900">{a.title}</div>
            {a.body && <p className="line-clamp-2 text-xs text-slate-500">{a.body}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}
