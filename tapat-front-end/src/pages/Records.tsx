import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import EvidenceGallery from '../components/EvidenceGallery'
import Modal from '../components/Modal'
import MySafDues from '../components/MySafDues'
import StudentPicker from '../components/StudentPicker'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { PENALTY_LABEL, SUB_STATUS_LABEL, type Penalty, type StudentOption } from '../lib/participation'
import { errMsg, today, type ProjectSummary } from '../lib/projects'

type Action = { kind: 'accept' | 'reject' | 'settle' | 'cancel'; penalty: Penalty } | null
type Filter = 'all' | 'unsettled' | 'pending' | 'settled' | 'excused' | 'cancelled'

const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['unsettled', 'Unsettled'],
  ['pending', 'Appeal pending'],
  ['settled', 'Settled'],
  ['excused', 'Excused'],
  ['cancelled', 'Cancelled'],
]

const PILL: Record<Penalty['status'], string> = {
  unsettled: 'bg-yellow-200 text-amber-900',
  settled: 'bg-sky-100 text-sky-900',
  excused: 'bg-emerald-200 text-emerald-900',
  cancelled: 'bg-slate-200 text-slate-600',
}

const input = 'w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const label = 'mb-1 block text-lg font-extrabold text-slate-900'

function IssueForm({
  students,
  projects,
  onClose,
  onSaved,
}: {
  students: StudentOption[]
  projects: ProjectSummary[]
  onClose: () => void
  onSaved: () => void
}) {
  const [studentCode, setStudentCode] = useState('')
  const [projectId, setProjectId] = useState('')
  const [eventName, setEventName] = useState('')
  const [eventDate, setEventDate] = useState(today())
  const [sanction, setSanction] = useState('')
  const [present, setPresent] = useState<Set<string>>(new Set())
  const [onlyAbsent, setOnlyAbsent] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Students already marked present for this event and date are hidden, to make finding the absent ones quick.
  useEffect(() => {
    if (!projectId || !eventDate) {
      setPresent(new Set())
      return
    }
    let live = true
    api<string[]>(`/attendance/present?projectId=${projectId}&eventDate=${eventDate}`)
      .then((c) => live && setPresent(new Set(c)))
      .catch(() => live && setPresent(new Set()))
    return () => {
      live = false
    }
  }, [projectId, eventDate])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!studentCode) return setError('Choose the absent student.')
    setBusy(true)
    try {
      await api('/penalties', {
        method: 'POST',
        body: JSON.stringify({
          studentCode,
          eventName: eventName.trim(),
          eventDate,
          sanction: sanction.trim(),
          projectId: projectId ? Number(projectId) : undefined,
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
    <Modal title="Issue Absence Citation" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className={label}>Linked CCS Event / Project (optional)</label>
          <select
            className={input}
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value)
              const p = projects.find((x) => String(x.id) === e.target.value)
              if (p && !eventName) setEventName(p.title)
            }}
          >
            <option value="">Not linked to a project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>Event Name</label>
            <input className={input} value={eventName} onChange={(e) => setEventName(e.target.value)} required />
          </div>
          <div>
            <label className={label}>Event Date</label>
            <input type="date" className={input} value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
          </div>
        </div>
        <div>
          <label className={label}>Absent Student</label>
          <StudentPicker students={students} value={studentCode} onChange={setStudentCode} hide={onlyAbsent ? present : undefined} />
          {present.size > 0 && (
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={onlyAbsent} onChange={(e) => setOnlyAbsent(e.target.checked)} className="accent-[#076137]" />
              Hide the {present.size} student{present.size === 1 ? '' : 's'} marked present for this event on this date
            </label>
          )}
        </div>
        <div>
          <label className={label}>Sanction / Penalty</label>
          <input
            className={input}
            placeholder={'\u20B150.00 Fine / 2-Hr Lab Assistance'}
            value={sanction}
            onChange={(e) => setSanction(e.target.value)}
            required
          />
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
          {busy ? 'Saving...' : 'Issue Citation'}
        </button>
      </form>
    </Modal>
  )
}

export default function Records() {
  const { user } = useAuth()
  const isOfficer = user?.role === 'officer'
  const [items, setItems] = useState<Penalty[]>([])
  const [students, setStudents] = useState<StudentOption[]>([])
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [issuing, setIssuing] = useState(false)
  const [action, setAction] = useState<Action>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const load = useCallback(async () => {
    try {
      setItems(await api<Penalty[]>('/penalties'))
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

  useEffect(() => {
    if (!isOfficer) return
    api<StudentOption[]>('/participation/students').then(setStudents).catch(() => undefined)
    api<ProjectSummary[]>('/projects')
      .then((p) => setProjects(p.filter((x) => x.status === 'ongoing' || x.status === 'completed')))
      .catch(() => undefined)
  }, [isOfficer])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((p) => {
      if (filter === 'pending' ? p.appeal?.status !== 'under_review' : filter !== 'all' && p.status !== filter) return false
      if (!q) return true
      return [p.studentName, p.studentCode, p.eventName, p.sanction].some((v) => v.toLowerCase().includes(q))
    })
  }, [items, search, filter])

  function closeAction() {
    setAction(null)
    setText('')
  }

  async function confirm() {
    if (!action) return
    const { kind, penalty } = action
    setBusy(true)
    setError('')
    try {
      if (kind === 'accept' || kind === 'reject') {
        await api(`/submissions/${penalty.appeal!.id}/decide`, {
          method: 'POST',
          body: JSON.stringify({ decision: kind === 'accept' ? 'accepted' : 'declined', response: text.trim() || undefined }),
        })
        setNotice(kind === 'accept' ? 'Excuse accepted. The citation is cleared.' : 'Excuse rejected.')
      } else if (kind === 'settle') {
        await api(`/penalties/${penalty.id}/settle`, { method: 'POST' })
        setNotice('Citation marked as settled.')
      } else {
        await api(`/penalties/${penalty.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: text.trim() }) })
        setNotice('Citation cancelled.')
      }
      closeAction()
      await load()
    } catch (e) {
      setError(errMsg(e))
      closeAction()
    } finally {
      setBusy(false)
    }
  }

  if (!user) return null
  const unsettled = items.filter((p) => p.status === 'unsettled').length

  function dialog() {
    if (!action) return null
    const { kind, penalty } = action
    const common = {
      busy,
      onCancel: closeAction,
      onConfirm: () => void confirm(),
      confirmDisabled: (kind === 'reject' || kind === 'cancel') && !text.trim(),
    }
    const box = (placeholder: string) => (
      <textarea
        className="mt-2 h-24 w-full rounded-lg border border-slate-300 px-3 py-2"
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    )
    const who = (
      <p className="font-bold text-slate-900">
        {penalty.studentName} &bull; {penalty.eventName}
      </p>
    )
    if (kind === 'accept') {
      return (
        <ConfirmDialog title="Accept this excuse?" confirmLabel="Yes, accept excuse" {...common}>
          {who}
          <p className="text-sm text-slate-500">The citation will be marked Excused / Cleared.</p>
          {box('Optional note to the student')}
        </ConfirmDialog>
      )
    }
    if (kind === 'reject') {
      return (
        <ConfirmDialog title="Reject this excuse?" confirmLabel="Yes, reject excuse" tone="danger" {...common}>
          {who}
          <p className="text-sm text-slate-500">The citation stays unsettled. The student will see your reason.</p>
          {box('Reason (required)')}
        </ConfirmDialog>
      )
    }
    if (kind === 'settle') {
      return (
        <ConfirmDialog title="Mark as settled?" confirmLabel="Yes, mark settled" {...common}>
          {who}
          <p className="text-sm text-slate-500">Sanction: {penalty.sanction}</p>
        </ConfirmDialog>
      )
    }
    return (
      <ConfirmDialog title="Cancel this citation?" confirmLabel="Yes, cancel citation" tone="danger" {...common}>
        {who}
        <p className="text-sm text-slate-500">Use this for a citation issued by mistake. It stays on the record as cancelled.</p>
        {box('Reason (required)')}
      </ConfirmDialog>
    )
  }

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
          <h2 className="text-2xl font-extrabold text-slate-900">
            {isOfficer ? 'Student Attendance Records & Citations' : 'My Student Records & Attendance Citations'}
          </h2>
          <p className="text-slate-500">{isOfficer ? 'Issue citations and decide excuse appeals' : `Student ID: ${user.studentId}`}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-yellow-200 px-4 py-2 text-sm font-bold text-slate-900">
            {unsettled} Unsettled Citation{unsettled === 1 ? '' : 's'}
          </span>
          {isOfficer && (
            <button onClick={() => setIssuing(true)} className="rounded-full bg-accent px-5 py-2.5 text-sm font-bold text-slate-900 shadow hover:brightness-95">
              + Issue Citation
            </button>
          )}
        </div>
      </div>

      {!isOfficer && <MySafDues />}

      {isOfficer && (
        <div className="rounded-2xl bg-white p-4 shadow">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search a student's name or ID, an event, or a sanction"
            className="w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {FILTERS.map(([key, name]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded-full px-4 py-1.5 text-sm font-bold ${filter === key ? 'bg-slate-900 text-white' : 'bg-[#e4eef8] text-slate-700'}`}
              >
                {name}
              </button>
            ))}
            <span className="ml-auto self-center text-xs text-slate-500">
              Showing {visible.length} of {items.length}
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-slate-500">Loading...</p>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-slate-500 shadow">{items.length === 0 ? 'No citations on record.' : 'No citation matches your search.'}</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {visible.map((p) => {
            const pending = p.appeal?.status === 'under_review'
            return (
              <div key={p.id} className="rounded-2xl bg-white p-5 shadow">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-bold text-slate-500">{p.studentCode}</div>
                  <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${PILL[p.status]}`}>{PENALTY_LABEL[p.status]}</span>
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900">{p.studentName}</h3>
                <p className="text-slate-500">
                  {p.eventName} ({new Date(p.eventDate + 'T00:00:00').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })})
                </p>
                <p className="mt-4 text-lg font-extrabold text-slate-900">Sanction: {p.sanction}</p>

                {p.status === 'cancelled' && p.note && <p className="mt-3 text-sm text-slate-500">Cancelled: {p.note}</p>}

                {p.appeal ? (
                  <div className="mt-3 rounded-xl bg-[#e4eef8] p-4 text-sm">
                    <p>
                      <span className="font-bold italic text-slate-600">Submitted Excuse: </span>
                      <span className="text-slate-700">{p.appeal.details}</span>
                    </p>
                    {p.appeal.files && p.appeal.files.length > 0 && <EvidenceGallery files={p.appeal.files} />}
                    {pending && isOfficer ? (
                      <div className="mt-3 flex gap-3">
                        <button onClick={() => setAction({ kind: 'accept', penalty: p })} className="flex-1 rounded-full bg-[#0b3522] py-2.5 font-bold text-white">
                          Accept Excuse
                        </button>
                        <button onClick={() => setAction({ kind: 'reject', penalty: p })} className="flex-1 rounded-full bg-red-200 py-2.5 font-bold text-danger">
                          Reject
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 font-bold italic text-slate-600">
                        {pending ? 'Waiting for a decision' : `Decision: ${SUB_STATUS_LABEL[p.appeal.status]}`}
                        {p.appeal.response ? ` \u2014 ${p.appeal.response}` : ''}
                      </p>
                    )}
                  </div>
                ) : (
                  p.status === 'unsettled' && <p className="mt-3 italic text-slate-500">No excuse appeal submitted yet.</p>
                )}

                {isOfficer && p.status === 'unsettled' && (
                  <div className="mt-4 flex gap-4 text-xs font-bold">
                    <button onClick={() => setAction({ kind: 'settle', penalty: p })} className="text-brand hover:underline">Mark settled</button>
                    {!pending && (
                      <button onClick={() => setAction({ kind: 'cancel', penalty: p })} className="text-danger hover:underline">Cancel citation</button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {issuing && (
        <IssueForm
          students={students}
          projects={projects}
          onClose={() => setIssuing(false)}
          onSaved={() => {
            setIssuing(false)
            setNotice('Citation issued.')
            void load()
          }}
        />
      )}
      {dialog()}
    </div>
  )
}
