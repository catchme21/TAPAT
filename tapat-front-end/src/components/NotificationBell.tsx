import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { timeAgo } from '../lib/overview'
import { BellIcon } from './navIcons'

interface Notif {
  id: number
  title: string
  body: string
  link: string | null
  read: boolean
  createdAt: string
}

// The bell: an unread count, and a list of the person's own notifications.
export default function NotificationBell() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<{ items: Notif[]; unread: number }>({ items: [], unread: 0 })

  const load = useCallback(() => {
    api<{ items: Notif[]; unread: number }>('/notifications')
      .then(setData)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [load])

  async function openItem(n: Notif) {
    setOpen(false)
    if (!n.read) await api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined)
    load()
    if (n.link) navigate(n.link)
  }

  async function readAll() {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => undefined)
    load()
  }

  return (
    <div className="relative">
      <button
        onClick={() => {
          setOpen((o) => !o)
          load()
        }}
        aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`}
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-slate-800 hover:bg-sky-200"
      >
        <BellIcon />
        {data.unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-12 z-40 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <span className="font-extrabold text-slate-900">Notifications</span>
              {data.unread > 0 && (
                <button onClick={() => void readAll()} className="text-xs font-bold text-brand hover:underline">Mark all as read</button>
              )}
            </div>
            <div className="max-h-96 overflow-y-auto">
              {data.items.length === 0 && <p className="p-4 text-sm text-slate-500">No notifications yet.</p>}
              {data.items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => void openItem(n)}
                  className={`block w-full border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${n.read ? '' : 'bg-emerald-50'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{n.title}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{timeAgo(n.createdAt)}</span>
                  </div>
                  {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.body}</p>}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
