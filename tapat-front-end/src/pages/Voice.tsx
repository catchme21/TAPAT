import { useCallback, useEffect, useState, type FormEvent } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import EvidenceGallery from '../components/EvidenceGallery'
import ImagePicker from '../components/ImagePicker'
import { useAuth } from '../auth/AuthContext'
import { ROLE_LABEL } from '../auth/roles'
import { api } from '../lib/api'
import { SUB_STATUS_LABEL, TYPE_LABEL, type Penalty, type Submission, type SubmissionType } from '../lib/participation'
import { errMsg } from '../lib/projects'

const input = 'w-full rounded-lg border border-slate-400 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const select = 'w-full rounded-lg border border-slate-400 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const label = 'mb-1 block text-sm font-extrabold text-slate-900'

const STATUS_STYLE = {
  under_review: 'text-slate-700',
  accepted: 'text-emerald-800',
  declined: 'text-danger',
} as const

export default function Voice() {
  const { user } = useAuth()
  const role = user?.role
  const isReviewer = role === 'officer' || role === 'admin_dean'
  const canSubmit = role === 'student' || role === 'instructor' || role === 'officer'

  const [items, setItems] = useState<Submission[]>([])
  const [citations, setCitations] = useState<Penalty[]>([])
  const [type, setType] = useState<SubmissionType>('suggestion')
  const [penaltyId, setPenaltyId] = useState('')
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState<{ item: Submission; decision: 'accepted' | 'declined' } | null>(null)
  const [response, setResponse] = useState('')

  const load = useCallback(async () => {
    try {
      setItems(await api<Submission[]>('/submissions'))
      setError('')
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadCitations = useCallback(async () => {
    if (role !== 'student') return
    try {
      setCitations(await api<Penalty[]>('/penalties'))
    } catch {
      setCitations([])
    }
  }, [role])

  useEffect(() => {
    void load()
    void loadCitations()
  }, [load, loadCitations])

  if (!user) return null
  const appealable = citations.filter((c) => c.status === 'unsettled' && !c.appeal)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    if (type === 'appeal' && !penaltyId) return setFormError('Choose the citation you are appealing.')
    if (type === 'appeal' && files.length === 0) return setFormError('Attach at least one image as evidence.')
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('type', type)
      fd.append('title', title.trim())
      fd.append('details', details.trim())
      if (type === 'appeal') {
        fd.append('penaltyId', penaltyId)
        files.forEach((f) => fd.append('files', f))
      }
      await api('/submissions', { method: 'POST', body: fd })
      setNotice(type === 'appeal' ? 'Your excuse appeal was submitted.' : 'Thank you. Your submission was logged.')
      setTitle('')
      setDetails('')
      setPenaltyId('')
      await Promise.all([load(), loadCitations()])
      setFiles([])
    } catch (err) {
      setFormError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  async function confirmReview() {
    if (!review) return
    setBusy(true)
    setError('')
    try {
      await api(`/submissions/${review.item.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision: review.decision, response: response.trim() || undefined }),
      })
      setNotice(review.decision === 'accepted' ? 'Submission accepted.' : 'Submission declined.')
      setReview(null)
      setResponse('')
      await load()
    } catch (err) {
      setError(errMsg(err))
      setReview(null)
    } finally {
      setBusy(false)
    }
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

      <div className={`grid gap-6 ${canSubmit ? 'lg:grid-cols-2' : ''}`}>
        {canSubmit && (
          <form onSubmit={onSubmit} className="rounded-2xl bg-white p-6 shadow">
            <h2 className="text-2xl font-extrabold text-slate-900">Submit Suggestion, Concern, or Appeal</h2>
            <p className="mb-4 text-sm text-slate-500">Logged directly to the CCS Participation &amp; Accountability Ledger</p>

            <div className="space-y-4">
              <div>
                <label className={label}>Submission Type</label>
                <select
                  className={select}
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value as SubmissionType)
                    setPenaltyId('')
                  }}
                >
                  <option value="suggestion">Suggestion</option>
                  <option value="concern">Concern (private)</option>
                  {role === 'student' && <option value="appeal">Attendance Penalty Excuse / Appeal</option>}
                </select>
              </div>

              {type === 'appeal' && (
                <div>
                  <label className={label}>Select Citation to Appeal</label>
                  <select className={select} value={penaltyId} onChange={(e) => setPenaltyId(e.target.value)}>
                    <option value="">{appealable.length ? 'Choose a citation' : 'No unsettled citations to appeal'}</option>
                    {appealable.map((c) => (
                      <option key={c.id} value={c.id}>{c.eventName} (Unsettled)</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className={label}>Subject / Title</label>
                <input
                  className={input}
                  placeholder={type === 'appeal' ? 'Excuse Appeal for General Assembly Absence' : 'Short title'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className={label}>Details / Justification</label>
                <textarea
                  className={`${input} h-32`}
                  placeholder="Provide complete details or medical/academic excuse explanation..."
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  required
                />
              </div>
            </div>

            {type === 'appeal' && <ImagePicker files={files} onChange={setFiles} onError={setFormError} />}
            {formError && <p className="mt-3 text-sm font-semibold text-danger">{formError}</p>}
            <button type="submit" disabled={busy} className="mt-4 w-full rounded-xl bg-accent py-3 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
              {busy ? 'Submitting...' : type === 'appeal' ? 'Submit Appeal' : 'Submit'}
            </button>
          </form>
        )}

        <div className="rounded-2xl bg-white p-6 shadow">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-2xl font-extrabold text-slate-900">Department Participation &amp; Appeal Tracker</h2>
            <span className="text-sm text-slate-500">Live status updates</span>
          </div>
          {loading && <p className="text-slate-500">Loading...</p>}
          {!loading && items.length === 0 && <p className="text-slate-500">Nothing submitted yet.</p>}
          <div className="space-y-4">
            {items.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-300 bg-[#e4eef8] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-emerald-200 px-3 py-1 text-[11px] font-bold text-emerald-900">
                    {TYPE_LABEL[s.type]} &bull; {ROLE_LABEL[s.role].toUpperCase()}
                  </span>
                  <span className={`text-sm font-bold ${STATUS_STYLE[s.status]}`}>{SUB_STATUS_LABEL[s.status]}</span>
                </div>
                <h3 className="mt-3 font-extrabold text-slate-900">{s.title}</h3>
                <p className="text-sm text-slate-700">{s.details}</p>
                {s.files && s.files.length > 0 && <EvidenceGallery files={s.files} />}
                {s.penalty && (
                  <p className="mt-1 text-xs text-slate-500">Citation: {s.penalty.eventName} &mdash; {s.penalty.sanction}</p>
                )}
                {s.by && <p className="mt-1 text-xs italic text-slate-500">Submitted by {s.by}{s.mine ? ' (you)' : ''}</p>}
                {s.response && <p className="mt-1 text-sm font-semibold italic text-slate-600">Response: {s.response}</p>}
                {isReviewer && s.status === 'under_review' && !s.mine && (
                  <div className="mt-3 flex gap-3">
                    <button onClick={() => setReview({ item: s, decision: 'accepted' })} className="rounded-lg bg-brand px-4 py-1.5 text-xs font-bold text-white">
                      Accept
                    </button>
                    <button onClick={() => setReview({ item: s, decision: 'declined' })} className="rounded-lg bg-danger px-4 py-1.5 text-xs font-bold text-white">
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {review && (
        <ConfirmDialog
          title={review.decision === 'accepted' ? 'Accept this submission?' : 'Decline this submission?'}
          confirmLabel={review.decision === 'accepted' ? 'Yes, accept' : 'Yes, decline'}
          tone={review.decision === 'accepted' ? 'brand' : 'danger'}
          busy={busy}
          confirmDisabled={review.decision === 'declined' && !response.trim()}
          onCancel={() => {
            setReview(null)
            setResponse('')
          }}
          onConfirm={() => void confirmReview()}
        >
          <p className="font-bold text-slate-900">{review.item.title}</p>
          <label className="block text-sm font-bold text-slate-800">
            {review.decision === 'accepted' ? 'Response (optional)' : 'Response (required)'}
          </label>
          <textarea
            className="h-24 w-full rounded-lg border border-slate-300 px-3 py-2"
            value={response}
            onChange={(e) => setResponse(e.target.value)}
            placeholder={review.decision === 'accepted' ? 'For example: Included in CCS Week 2027 lineup' : 'Explain the decision'}
          />
        </ConfirmDialog>
      )}
    </div>
  )
}



