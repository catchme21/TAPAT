import { useState, type FormEvent } from 'react'
import Modal from '../components/Modal'
import { api } from '../lib/api'
import { currentSchoolYear, errMsg, type ProjectSummary } from '../lib/projects'

const input = 'w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const label = 'mb-1 block text-lg font-extrabold text-slate-900'

export default function ProjectForm({
  project,
  isAdmin,
  onClose,
  onSaved,
}: {
  project?: ProjectSummary
  isAdmin: boolean
  onClose: () => void
  onSaved: (id: number) => void
}) {
  const editing = !!project
  const [title, setTitle] = useState(project?.title ?? '')
  const [semester, setSemester] = useState<'1st' | '2nd'>(project?.semester ?? '1st')
  const [schoolYear, setSchoolYear] = useState(project?.schoolYear ?? currentSchoolYear())
  const [proposed, setProposed] = useState(project ? String(project.proposedBudget) : '')
  const [approved, setApproved] = useState(project?.approvedBudget != null ? String(project.approvedBudget) : '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!/^\d{4}-\d{4}$/.test(schoolYear)) return setError('School year must look like 2026-2027.')
    const body: Record<string, unknown> = {
      title: title.trim(),
      description: description.trim(),
      semester,
      schoolYear,
      proposedBudget: Number(proposed),
    }
    if (editing && isAdmin && project.approvedBudget != null && approved !== '') {
      body.approvedBudget = Number(approved)
    }
    setBusy(true)
    try {
      const res = await api<{ id: number }>(editing ? `/projects/${project.id}` : '/projects', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      })
      onSaved(res.id ?? project?.id ?? 0)
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  const resubmit = editing && project.status === 'rejected' && !isAdmin
  const submitText = !editing
    ? 'Submit Project for Dept. Admin/Dean Review'
    : resubmit
      ? 'Save and resubmit for review'
      : 'Save changes'

  return (
    <Modal title={editing ? 'Edit CCS Project' : 'Create New CCS Project Proposal'} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className={label}>Project Title</label>
          <input className={input} placeholder="Enter project title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>Semester</label>
            <select className={input} value={semester} onChange={(e) => setSemester(e.target.value as '1st' | '2nd')}>
              <option value="1st">1st Semester</option>
              <option value="2nd">2nd Semester</option>
            </select>
          </div>
          <div>
            <label className={label}>Proposed Budget (&#8369;)</label>
            <input type="number" min="1" step="0.01" className={input} value={proposed} onChange={(e) => setProposed(e.target.value)} required />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>School Year</label>
            <input className={input} placeholder="2026-2027" value={schoolYear} onChange={(e) => setSchoolYear(e.target.value)} required />
          </div>
          {editing && isAdmin && project.approvedBudget != null && (
            <div>
              <label className={label}>Approved Budget (&#8369;)</label>
              <input type="number" min="1" step="0.01" className={input} value={approved} onChange={(e) => setApproved(e.target.value)} />
            </div>
          )}
        </div>
        <div>
          <label className={label}>Description</label>
          <textarea
            className={`${input} h-32`}
            placeholder="Describe student beneficiaries, timeline, and expected deliverables..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
          {busy ? 'Saving...' : submitText}
        </button>
      </form>
    </Modal>
  )
}
