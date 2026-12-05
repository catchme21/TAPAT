import { useCallback, useEffect, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import type { Role } from '../auth/roles'
import { api } from '../lib/api'
import { errMsg, peso, type Deliverable, type ExpenseRow, type ProjectDetail as Detail } from '../lib/projects'

type Pending = 'accept' | 'reject' | 'reopen' | 'complete' | null

export default function ProjectDetail({
  id,
  role,
  onClose,
  onChanged,
  onEdit,
  onExpense,
}: {
  id: number
  role: Role
  onClose: () => void
  onChanged: () => void
  onEdit: (p: Detail) => void
  onExpense: (p: Detail, e?: ExpenseRow) => void
}) {
  const [p, setP] = useState<Detail | null>(null)
  const [items, setItems] = useState<Deliverable[]>([])
  const [dirty, setDirty] = useState(false)
  const [newItem, setNewItem] = useState('')
  const [approved, setApproved] = useState('')
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending>(null)
  const [voidTarget, setVoidTarget] = useState<ExpenseRow | null>(null)
  const [voidReason, setVoidReason] = useState('')

  // Only the Dean reviews projects.
  const isAdmin = role === 'admin_dean'
  const isOfficer = role === 'officer'
  const canEditList = isAdmin || isOfficer

  const load = useCallback(async () => {
    try {
      const d = await api<Detail>(`/projects/${id}`)
      setP(d)
      setItems(d.deliverables)
      setDirty(false)
      setApproved(String(d.proposedBudget))
      setError('')
    } catch (e) {
      setError(errMsg(e))
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  async function run(fn: () => Promise<unknown>, done?: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
      if (done) setNotice(done)
      await load()
      onChanged()
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  if (!p) {
    return (
      <Modal title="Project" onClose={onClose}>
        {error ? <p className="font-semibold text-danger">{error}</p> : <p className="text-slate-500">Loading...</p>}
      </Modal>
    )
  }

  const canEditProject = isAdmin || (isOfficer && (p.status === 'under_review' || p.status === 'rejected'))
  const canRecord = isOfficer && (p.status === 'ongoing' || p.status === 'completed')
  const canEditExpenses = canEditList && (p.status === 'ongoing' || p.status === 'completed')
  const remaining = p.approvedBudget == null ? null : p.approvedBudget - p.disbursed
  const locked = (d: Deliverable) => !canEditList || (d.signoff && !isAdmin)
  const update = (next: Deliverable[]) => {
    setItems(next)
    setDirty(true)
  }

  function startAccept() {
    if (!(Number(approved) > 0)) return setError('Enter a valid approved budget.')
    setError('')
    setPending('accept')
  }

  function startReject() {
    if (!remarks.trim()) return setError('Add a remark explaining the rejection.')
    setError('')
    setPending('reject')
  }

  async function doConfirm() {
    const kind = pending
    setPending(null)
    if (kind === 'accept') {
      await run(
        () => api(`/projects/${id}/review`, { method: 'POST', body: JSON.stringify({ decision: 'accept', approvedBudget: Number(approved), remarks }) }),
        'Project accepted.',
      )
    } else if (kind === 'reject') {
      await run(
        () => api(`/projects/${id}/review`, { method: 'POST', body: JSON.stringify({ decision: 'reject', remarks }) }),
        'Project rejected.',
      )
    } else if (kind === 'reopen') {
      await run(() => api(`/projects/${id}/reopen`, { method: 'POST' }), 'Project reopened. It is under review again.')
    } else if (kind === 'complete') {
      await run(() => api(`/projects/${id}/complete`, { method: 'POST' }), 'Project marked as completed.')
    }
  }

  function pendingDialog() {
    if (!pending) return null
    const common = { busy, onConfirm: () => void doConfirm(), onCancel: () => setPending(null) }
    if (pending === 'accept') {
      return (
        <ConfirmDialog title="Accept this project?" confirmLabel="Yes, accept project" {...common}>
          <p className="font-bold text-slate-900">{p!.title}</p>
          <p>
            Approved budget: <span className="font-extrabold text-brand">{peso(Number(approved))}</span>
          </p>
          <p className="text-sm text-slate-500">Once accepted, the officer can start recording expenses.</p>
        </ConfirmDialog>
      )
    }
    if (pending === 'reject') {
      return (
        <ConfirmDialog title="Reject this project?" confirmLabel="Yes, reject project" tone="danger" {...common}>
          <p className="font-bold text-slate-900">{p!.title}</p>
          <p className="rounded-lg bg-slate-50 p-3 text-sm">
            <span className="font-bold">Your remark to the officer: </span>
            {remarks}
          </p>
          <p className="text-sm text-slate-500">The officer can edit and resubmit it. You can also reopen it later if this was a mistake.</p>
        </ConfirmDialog>
      )
    }
    if (pending === 'reopen') {
      return (
        <ConfirmDialog title="Reopen this project?" confirmLabel="Yes, reopen" {...common}>
          <p className="font-bold text-slate-900">{p!.title}</p>
          <p className="text-sm text-slate-500">It goes back to Under Review and the rejection remark is cleared, so you can accept or reject it again.</p>
        </ConfirmDialog>
      )
    }
    return (
      <ConfirmDialog title="Mark as completed?" confirmLabel="Yes, mark completed" {...common}>
        <p className="font-bold text-slate-900">{p!.title}</p>
        <p className="text-sm text-slate-500">The project will show as Completed. Expenses and the checklist can still be corrected afterwards.</p>
      </ConfirmDialog>
    )
  }

  return (
    <>
      <Modal title={p.title} onClose={onClose} wide>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm font-bold text-brand">
            <span>{p.semester} Sem &bull; SY {p.schoolYear}</span>
            <StatusBadge status={p.status} />
            {canEditProject && (
              <button onClick={() => onEdit(p)} className="ml-auto rounded-lg border border-brand px-3 py-1 text-xs font-bold text-brand hover:bg-brand hover:text-white">
                Edit project
              </button>
            )}
          </div>
          {p.description && <p className="text-slate-600">{p.description}</p>}
          {p.remarks && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <span className="font-bold">Dean remarks: </span>
              {p.remarks}
            </p>
          )}

          {error && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-danger">{error}</p>}
          {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{notice}</p>}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ['Proposed', peso(p.proposedBudget)],
              ['Approved', peso(p.approvedBudget)],
              ['Disbursed', peso(p.disbursed)],
              ['Remaining', peso(remaining)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-3">
                <div className="text-xs text-slate-500">{k}</div>
                <div className="text-lg font-extrabold text-slate-900">{v}</div>
              </div>
            ))}
          </div>

          {isAdmin && p.status === 'under_review' && (
            <div className="rounded-xl border-2 border-accent bg-amber-50 p-4">
              <h3 className="font-extrabold text-slate-900">Dept. Admin/Dean review</h3>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-slate-600">Approved budget (&#8369;)</label>
                  <input type="number" min="1" step="0.01" value={approved} onChange={(e) => setApproved(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">Remarks (required to reject)</label>
                  <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
                </div>
              </div>
              <div className="mt-3 flex gap-3">
                <button disabled={busy} onClick={startAccept} className="rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white disabled:opacity-60">
                  Accept Project
                </button>
                <button disabled={busy} onClick={startReject} className="rounded-lg bg-danger px-5 py-2 text-sm font-bold text-white disabled:opacity-60">
                  Reject
                </button>
              </div>
            </div>
          )}

          {isAdmin && p.status === 'rejected' && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4">
              <p className="text-sm text-amber-900">
                This project was rejected. If that was a mistake, reopen it and it goes back to Under Review, so you can decide again.
              </p>
              <button disabled={busy} onClick={() => setPending('reopen')} className="mt-3 rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white disabled:opacity-60">
                Reopen for review
              </button>
            </div>
          )}

          {isAdmin && p.status === 'ongoing' && (
            <button disabled={busy} onClick={() => setPending('complete')} className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">
              Mark as completed
            </button>
          )}

          <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3">
            <div>
              <div className="font-extrabold text-slate-900">
                Project TCS Score ({p.deliverablesDone}/{p.deliverablesTotal} &times; 100)
              </div>
              <div className="text-xs text-slate-500">Verified deliverables checklist</div>
            </div>
            <div className="text-3xl font-extrabold text-slate-900">{p.tcs == null ? '\u2014' : `${p.tcs.toFixed(1)}%`}</div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-extrabold tracking-wide text-slate-900">REQUIRED TRANSPARENCY DELIVERABLES</h3>
            <div className="space-y-2">
              {items.map((d, i) => (
                <div key={d.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${d.done ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
                  <input
                    type="checkbox"
                    checked={d.done}
                    disabled={locked(d)}
                    onChange={() => update(items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                    className="h-5 w-5 accent-[#076137]"
                  />
                  <input
                    value={d.label}
                    readOnly={locked(d)}
                    onChange={(e) => update(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    className="flex-1 bg-transparent outline-none"
                  />
                  {d.signoff && <span className="text-[10px] font-bold text-amber-700">DEAN</span>}
                  {d.done && <span className="text-sm font-bold text-emerald-700">&#10003; Completed</span>}
                  {!locked(d) && (
                    <button onClick={() => update(items.filter((_, j) => j !== i))} aria-label="Remove" className="text-xl text-slate-400 hover:text-danger">
                      &times;
                    </button>
                  )}
                </div>
              ))}
            </div>
            {canEditList && (
              <div className="mt-3 flex gap-2">
                <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add a requirement" className="flex-1 rounded-lg border border-slate-300 px-3 py-2" />
                <button
                  onClick={() => {
                    if (!newItem.trim()) return
                    update([...items, { id: crypto.randomUUID(), label: newItem.trim(), done: false, signoff: false }])
                    setNewItem('')
                  }}
                  className="rounded-lg border border-brand px-4 text-sm font-bold text-brand"
                >
                  Add
                </button>
                {dirty && (
                  <button
                    disabled={busy}
                    onClick={() => run(() => api(`/projects/${id}/deliverables`, { method: 'PATCH', body: JSON.stringify({ items }) }), 'Checklist saved.')}
                    className="rounded-lg bg-brand px-4 text-sm font-bold text-white disabled:opacity-60"
                  >
                    Save checklist
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-extrabold tracking-wide text-slate-900">RECORDED EXPENSE RECEIPTS</h3>
              {canRecord && (
                <button onClick={() => onExpense(p)} className="rounded-full bg-brand px-4 py-1.5 text-xs font-bold text-white">
                  Record Expense
                </button>
              )}
            </div>
            <div className="space-y-2">
              {p.expenses.length === 0 && <p className="text-sm text-slate-500">No expenses recorded yet.</p>}
              {p.expenses.map((e) => (
                <div key={e.id} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-[#e4eef8] px-4 py-3">
                  <div className={`flex-1 ${e.voided ? 'text-slate-400 line-through' : ''}`}>
                    {e.description} <span className="text-sm text-slate-400">({e.expenseDate})</span>
                    {e.voided && <span className="ml-2 text-xs text-danger">Voided: {e.voidReason}</span>}
                  </div>
                  <div className={`font-extrabold ${e.voided ? 'text-slate-400 line-through' : 'text-brand'}`}>{peso(e.amount)}</div>
                  {canEditExpenses && !e.voided && (
                    <div className="flex gap-2 text-xs font-bold">
                      <button onClick={() => onExpense(p, e)} className="text-brand hover:underline">Edit</button>
                      <button onClick={() => setVoidTarget(e)} className="text-danger hover:underline">Void</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {pendingDialog()}

      {voidTarget && (
        <ConfirmDialog
          title="Void this expense?"
          confirmLabel="Void expense"
          tone="danger"
          busy={busy}
          confirmDisabled={!voidReason.trim()}
          onCancel={() => {
            setVoidTarget(null)
            setVoidReason('')
          }}
          onConfirm={() => {
            const target = voidTarget
            const reason = voidReason.trim()
            setVoidTarget(null)
            setVoidReason('')
            void run(() => api(`/expenses/${target.id}/void`, { method: 'POST', body: JSON.stringify({ reason }) }), 'Expense voided.')
          }}
        >
          <p>
            <span className="font-bold text-slate-900">{voidTarget.description}</span> ({peso(voidTarget.amount)})
          </p>
          <p className="text-sm text-slate-500">A voided expense stays on the list, struck through, with your reason. It no longer counts toward the budget.</p>
          <label className="block text-sm font-bold text-slate-800">Reason for voiding</label>
          <input
            autoFocus
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </ConfirmDialog>
      )}
    </>
  )
}
