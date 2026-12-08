import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Modal from './Modal'
import { api, apiBlob } from '../lib/api'
import type { StudentOption } from '../lib/participation'
import { errMsg, today, type ProjectSummary } from '../lib/projects'

interface Sheet {
  id: number
  originalName: string
  uploadedByName: string
  createdAt: string
}

interface Summary {
  sessions: { eventDate: string; count: number }[]
  sheets: Sheet[]
}

interface Result {
  recorded: number
  alreadyRecorded: number
  requirement: 'updated' | 'already done' | 'none'
}

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const input = 'w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const label = 'mb-1 block text-lg font-extrabold text-slate-900'

export default function AttendanceForm({
  projects,
  onClose,
  onSaved,
}: {
  projects: ProjectSummary[]
  onClose: () => void
  onSaved: () => void
}) {
  const [projectId, setProjectId] = useState(String(projects[0]?.id ?? ''))
  const [eventDate, setEventDate] = useState(today())
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [file, setFile] = useState<File | null>(null)
  const [students, setStudents] = useState<StudentOption[]>([])
  const [summary, setSummary] = useState<Summary>({ sessions: [], sheets: [] })
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api<StudentOption[]>('/participation/students').then(setStudents).catch(() => undefined)
  }, [])

  const loadSummary = useCallback(() => {
    if (!projectId) return
    api<Summary>(`/attendance?projectId=${projectId}`).then(setSummary).catch(() => undefined)
  }, [projectId])

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  const filtered = useMemo(() => {
    const t = search.trim().toLowerCase()
    return students.filter((s) => !t || s.fullName.toLowerCase().includes(t) || s.studentId.toLowerCase().includes(t))
  }, [students, search])

  const toggle = (code: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })

  function choose(list: FileList | null) {
    const f = list?.[0]
    if (!f) return
    if (!ALLOWED.includes(f.type) || f.size > 5 * 1024 * 1024) {
      setError('Use a JPG, PNG, WEBP or PDF file up to 5 MB.')
      return
    }
    setError('')
    setFile(f)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (selected.size === 0) return setError('Select at least one student who attended.')
    const fd = new FormData()
    fd.append('projectId', projectId)
    fd.append('eventDate', eventDate)
    fd.append('studentCodes', JSON.stringify(Array.from(selected)))
    if (file) fd.append('file', file)
    setBusy(true)
    try {
      setResult(await api<Result>('/attendance', { method: 'POST', body: fd }))
      setSelected(new Set())
      setFile(null)
      loadSummary()
      onSaved()
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  async function view(s: Sheet) {
    try {
      const url = URL.createObjectURL(await apiBlob(`/attendance/${s.id}/file`))
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (err) {
      setError(errMsg(err))
    }
  }

  const sameDate = summary.sessions.find((s) => s.eventDate === eventDate)

  return (
    <Modal title="Upload Attendance List" onClose={onClose}>
      {result ? (
        <div className="space-y-3">
          <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
            Attendance saved: {result.recorded} student{result.recorded === 1 ? '' : 's'} recorded
            {result.alreadyRecorded > 0 ? `, ${result.alreadyRecorded} were already on the list` : ''}.
          </p>
          <p className="text-sm text-slate-700">
            {result.requirement === 'updated' && 'The attendance requirement of this project was marked as completed, so its TCS was updated.'}
            {result.requirement === 'already done' && 'The attendance requirement of this project was already completed.'}
            {result.requirement === 'none' && 'This project has no attendance requirement on its checklist, so the TCS did not change. You can add one from the project details.'}
          </p>
          <p className="text-sm text-slate-500">Students who did not attend are cited from Records &amp; Penalties, with Issue Citation.</p>
          <div className="flex gap-3">
            <button onClick={() => setResult(null)} className="rounded-lg border border-brand px-5 py-2 text-sm font-bold text-brand">Record another</button>
            <button onClick={onClose} className="rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white">Done</button>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={label}>Linked CCS Event / Project</label>
              <select className={input} value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>Event Date</label>
              <input type="date" className={input} value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
            </div>
          </div>
          {sameDate && (
            <p className="rounded-lg bg-sky-50 p-2 text-xs text-sky-900">
              {sameDate.count} student{sameDate.count === 1 ? ' is' : 's are'} already recorded for this date. You can add more.
            </p>
          )}

          <div>
            <div className="flex items-end justify-between gap-2">
              <label className={label}>Students who attended ({selected.size} selected)</label>
              <div className="mb-1 flex gap-3 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setSelected((prev) => new Set([...prev, ...filtered.map((s) => s.studentId)]))}
                  className="text-brand hover:underline"
                >
                  Select all shown
                </button>
                <button type="button" onClick={() => setSelected(new Set())} className="text-danger hover:underline">Clear</button>
              </div>
            </div>
            <input className={input} placeholder="Search by name or student ID" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white">
              {filtered.length === 0 && <p className="p-3 text-sm text-slate-500">No student found.</p>}
              {filtered.map((s) => (
                <label key={s.id} className={`flex cursor-pointer items-center gap-3 border-b border-slate-100 px-4 py-2 text-sm hover:bg-emerald-50 ${selected.has(s.studentId) ? 'bg-emerald-50' : ''}`}>
                  <input type="checkbox" checked={selected.has(s.studentId)} onChange={() => toggle(s.studentId)} className="h-4 w-4 accent-[#076137]" />
                  <span className="flex-1 font-semibold">{s.fullName}</span>
                  <span className="text-slate-500">{s.studentId}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className={label}>Photo or PDF of the attendance sheet (optional)</label>
            <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => { choose(e.target.files); e.target.value = '' }} />
            <button
              type="button"
              onClick={() => picker.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                choose(e.dataTransfer.files)
              }}
              className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 px-4 py-5 text-center hover:border-brand hover:bg-emerald-50"
            >
              <span className="font-extrabold">{file ? file.name : 'Upload File'}</span>
              <span className="text-xs text-slate-500">Click or drop a JPG, PNG, WEBP or PDF (up to 5 MB)</span>
            </button>
          </div>

          {error && <p className="text-sm font-semibold text-danger">{error}</p>}
          <button type="submit" disabled={busy || !projectId} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
            {busy ? 'Saving...' : 'Save Attendance & Update TCS'}
          </button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-200 pt-4">
        <div className="text-sm font-extrabold text-slate-900">Already recorded for this project</div>
        {summary.sessions.length === 0 && <p className="mt-1 text-sm text-slate-500">No attendance yet.</p>}
        <ul className="mt-2 space-y-1">
          {summary.sessions.map((s) => (
            <li key={s.eventDate} className="rounded bg-slate-50 px-3 py-1.5 text-sm">
              {new Date(s.eventDate + 'T00:00:00').toLocaleDateString()}: {s.count} student{s.count === 1 ? '' : 's'} attended
            </li>
          ))}
          {summary.sheets.map((s) => (
            <li key={s.id} className="flex items-center justify-between rounded bg-slate-50 px-3 py-1.5 text-sm">
              <span className="min-w-0 truncate">
                Sheet: {s.originalName} <span className="text-xs text-slate-400">({s.uploadedByName}, {new Date(s.createdAt).toLocaleDateString()})</span>
              </span>
              <button onClick={() => void view(s)} className="ml-3 shrink-0 font-bold text-brand hover:underline">View</button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
