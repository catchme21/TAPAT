import { useCallback, useEffect, useState, type FormEvent } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import Modal from '../components/Modal'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { formatRange, isUpcoming, type Announcement } from '../lib/announcements'
import { errMsg, today } from '../lib/projects'

const input = 'w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const label = 'mb-1 block text-lg font-extrabold text-slate-900'

function AnnouncementForm({ item, onClose, onSaved }: { item?: Announcement; onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<'event' | 'memo'>(item?.kind ?? 'event')
  const [title, setTitle] = useState(item?.title ?? '')
  const [body, setBody] = useState(item?.body ?? '')
  const [eventDate, setEventDate] = useState(item?.eventDate ?? today())
  const [endDate, setEndDate] = useState(item?.endDate ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api(item ? `/announcements/${item.id}` : '/announcements', {
        method: item ? 'PATCH' : 'POST',
        body: JSON.stringify({
          kind,
          title: title.trim(),
          body: body.trim(),
          eventDate,
          endDate: endDate || (item ? null : undefined),
        }),
      })
      onSaved()
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={item ? 'Edit Announcement' : 'Publish Announcement'} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>Type</label>
            <select className={input} value={kind} onChange={(e) => setKind(e.target.value as 'event' | 'memo')}>
              <option value="event">Event</option>
              <option value="memo">Official memo / notice</option>
            </select>
          </div>
          <div>
            <label className={label}>Title</label>
            <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>Date</label>
            <input type="date" className={input} value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
          </div>
          <div>
            <label className={label}>Until (optional)</label>
            <input type="date" className={input} value={endDate} min={eventDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={label}>Details</label>
          <textarea className={`${input} h-28`} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
          {busy ? 'Saving...' : item ? 'Save changes' : 'Publish'}
        </button>
      </form>
    </Modal>
  )
}

export default function Events() {
  const { user } = useAuth()
  const canManage = user?.role === 'officer' || user?.role === 'admin_dean'
  const [items, setItems] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState<{ item?: Announcement } | null>(null)
  const [archiving, setArchiving] = useState<Announcement | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setItems(await api<Announcement[]>('/announcements'))
      setError('')
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function archive() {
    if (!archiving) return
    setBusy(true)
    try {
      await api(`/announcements/${archiving.id}/archive`, { method: 'POST' })
      setNotice(`"${archiving.title}" was archived.`)
      setArchiving(null)
      await load()
    } catch (e) {
      setError(errMsg(e))
      setArchiving(null)
    } finally {
      setBusy(false)
    }
  }

  const t = today()
  const upcoming = items.filter((a) => isUpcoming(a, t))
  const earlier = items.filter((a) => !isUpcoming(a, t)).reverse()

  const card = (a: Announcement) => (
    <div key={a.id} className="rounded-2xl bg-white p-5 shadow">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">{formatRange(a.eventDate, a.endDate)}</span>
        {a.kind === 'memo' && <span className="text-[10px] font-bold tracking-wide text-slate-500">MEMO</span>}
      </div>
      <h3 className="mt-3 text-xl font-extrabold text-slate-900">{a.title}</h3>
      {a.body && <p className="mt-1 text-sm text-slate-500">{a.body}</p>}
      {canManage && (
        <div className="mt-4 flex gap-4 text-xs font-bold">
          <button onClick={() => setForm({ item: a })} className="text-brand hover:underline">Edit</button>
          <button onClick={() => setArchiving(a)} className="text-danger hover:underline">Archive</button>
        </div>
      )}
    </div>
  )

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
          <h2 className="text-2xl font-extrabold text-slate-900">CCS Official Calendar, Events &amp; Memoranda</h2>
          <p className="text-slate-500">Centralized schedule of general assemblies, project milestones, and financial reporting deadlines</p>
        </div>
        {canManage && (
          <button onClick={() => setForm({})} className="rounded-full bg-accent px-5 py-2.5 text-sm font-bold text-slate-900 shadow hover:brightness-95">
            + Publish Announcement
          </button>
        )}
      </div>

      {loading && <p className="text-slate-500">Loading...</p>}
      {!loading && items.length === 0 && <p className="rounded-2xl bg-white p-6 text-slate-500 shadow">No announcements yet.</p>}

      {upcoming.length > 0 && <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{upcoming.map(card)}</div>}

      {earlier.length > 0 && (
        <>
          <h3 className="text-sm font-extrabold tracking-wide text-slate-500">EARLIER</h3>
          <div className="grid gap-5 opacity-80 md:grid-cols-2 xl:grid-cols-3">{earlier.map(card)}</div>
        </>
      )}

      {form && (
        <AnnouncementForm
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={() => {
            setNotice(form.item ? 'Announcement updated.' : 'Announcement published.')
            setForm(null)
            void load()
          }}
        />
      )}

      {archiving && (
        <ConfirmDialog
          title="Archive this announcement?"
          confirmLabel="Yes, archive"
          tone="danger"
          busy={busy}
          onCancel={() => setArchiving(null)}
          onConfirm={() => void archive()}
        >
          <p className="font-bold text-slate-900">{archiving.title}</p>
          <p className="text-sm text-slate-500">It will disappear from the calendar and the Overview. It stays in the records.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
