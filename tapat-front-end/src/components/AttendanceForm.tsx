import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Modal from './Modal'
import { api, apiBlob } from '../lib/api'
import type { StudentOption } from '../lib/participation'
import { errMsg, today, type ProjectSummary } from '../lib/projects'

interface Sheet {
  id: number
  projectId: number
  originalName: string
  mimeType: string
  uploadedByName: string
  createdAt: string
}

interface Result {
  sheetId: number
  penaltyId: number | null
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
  const [studentCode, setStudentCode] = useState('')
  const [sanction, setSanction] = useState('')
  const [eventDate, setEventDate] = useState(today())
  const [file, setFile] = useState<File | null>(null)
  const [students, setStudents] = useState<StudentOption[]>([])
  const [sheets, setSheets] = useState<Sheet[]>([])
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api<StudentOption[]>('/participation/students').then(setStudents).catch(() => undefined)
  }, [])

  const loadSheets = useCallback(() => {
    if (!projectId) return
    api<Sheet[]>(`/attendance?projectId=${projectId}`).then(setSheets).catch(() => undefined)
  }, [projectId])

  useEffect(() => {
    loadSheets()
  }, [loadSheets])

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
    if (!file) return setError('Attach the attendance sheet.')
    if (studentCode && !sanction.trim()) return setError('Enter the sanction for the absent student.')
    const fd = new FormData()
    fd.append('projectId', projectId)
    fd.append('eventDate', eventDate)
    if (studentCode) {
      fd.append('studentCode', studentCode)
      fd.append('sanction', sanction.trim())
    }
    fd.append('file', file)
    setBusy(true)
    try {
      setResult(await api<Result>('/attendance', { method: 'POST', body: fd }))
      setFile(null)
      loadSheets()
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

  return (
    <Modal title="Upload Attendance Sheet & Issue Absence Citation" onClose={onClose}>
      {result ? (
        <div className="space-y-3">
          <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Attendance sheet saved.</p>
          {result.penaltyId && <p className="text-sm text-slate-700">A citation was issued and the student was notified.</p>}
          <p className="text-sm text-slate-700">
            {result.requirement === 'updated' && 'The attendance requirement of this project was marked as completed, so its TCS was updated.'}
            {result.requirement === 'already done' && 'The attendance requirement of this project was already completed.'}
            {result.requirement === 'none' && 'This project has no attendance requirement on its checklist, so the TCS did not change. You can add one from the project details.'}
          </p>
          <div className="flex gap-3">
            <button onClick={() => setResult(null)} className="rounded-lg border border-brand px-5 py-2 text-sm font-bold text-brand">Upload another</button>
            <button onClick={onClose} className="rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white">Done</button>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className={label}>Linked CCS Event / Project</label>
            <select className={input} value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={label}>Absent Student</label>
              <select className={input} value={studentCode} onChange={(e) => setStudentCode(e.target.value)}>
                <option value="">None (sheet only)</option>
                {students.map((s) => (
                  <option key={s.id} value={s.studentId}>{s.fullName} ({s.studentId})</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>Sanction / Penalty</label>
              <input
                className={input}
                placeholder={'\u20B150.00 Fine / Community Service'}
                value={sanction}
                onChange={(e) => setSanction(e.target.value)}
                disabled={!studentCode}
              />
            </div>
          </div>
          <div>
            <label className={label}>Event Date</label>
            <input type="date" className={input} value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
          </div>
          <div>
            <label className={label}>Upload Attendance File</label>
            <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => { choose(e.target.files); e.target.value = '' }} />
            <button
              type="button"
              onClick={() => picker.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                choose(e.dataTransfer.files)
              }}
              className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 px-4 py-6 text-center hover:border-brand hover:bg-emerald-50"
            >
              <span className="font-extrabold">{file ? file.name : 'Upload File'}</span>
              <span className="text-xs text-slate-500">Click or drop a JPG, PNG, WEBP or PDF (up to 5 MB)</span>
            </button>
          </div>
          {error && <p className="text-sm font-semibold text-danger">{error}</p>}
          <button type="submit" disabled={busy || !projectId} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
            {busy ? 'Uploading...' : 'Upload Attendance, Update TCS & Notify Student'}
          </button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-200 pt-4">
        <div className="text-sm font-extrabold text-slate-900">Sheets already uploaded for this project</div>
        {sheets.length === 0 && <p className="mt-1 text-sm text-slate-500">None yet.</p>}
        <ul className="mt-2 space-y-1">
          {sheets.map((s) => (
            <li key={s.id} className="flex items-center justify-between rounded bg-slate-50 px-3 py-2 text-sm">
              <span className="min-w-0 truncate">
                {s.originalName} <span className="text-xs text-slate-400">({s.uploadedByName}, {new Date(s.createdAt).toLocaleDateString()})</span>
              </span>
              <button onClick={() => void view(s)} className="ml-3 shrink-0 font-bold text-brand hover:underline">View</button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
