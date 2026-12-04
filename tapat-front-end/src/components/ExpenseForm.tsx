import { useState, type FormEvent } from 'react'
import Modal from '../components/Modal'
import { api } from '../lib/api'
import { errMsg, today, type ExpenseRow, type ProjectSummary } from '../lib/projects'

const input = 'w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const label = 'mb-1 block text-lg font-extrabold text-slate-900'

export default function ExpenseForm({
  projects,
  projectId,
  expense,
  onClose,
  onSaved,
}: {
  projects: ProjectSummary[]
  projectId?: number
  expense?: ExpenseRow
  onClose: () => void
  onSaved: (projectId: number) => void
}) {
  const editing = !!expense
  const [pid, setPid] = useState(String(expense?.projectId ?? projectId ?? projects[0]?.id ?? ''))
  const [description, setDescription] = useState(expense?.description ?? '')
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [date, setDate] = useState(expense?.expenseDate ?? today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!pid) return setError('Choose an approved project.')
    setBusy(true)
    try {
      const body = JSON.stringify({ description: description.trim(), amount: Number(amount), expenseDate: date })
      if (editing) await api(`/expenses/${expense.id}`, { method: 'PATCH', body })
      else await api(`/projects/${pid}/expenses`, { method: 'POST', body })
      onSaved(Number(pid))
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? 'Edit Project Expense' : 'Record Verified Project Expense'} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className={label}>Select Approved Project</label>
          <select className={input} value={pid} onChange={(e) => setPid(e.target.value)} disabled={editing}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={label}>Expense Item / Vendor Description</label>
          <input className={input} placeholder="e.g., Official Receipt #4812 - Sound System Rental" value={description} onChange={(e) => setDescription(e.target.value)} required />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>Amount (&#8369;)</label>
            <input type="number" min="0.01" step="0.01" className={input} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
          <div>
            <label className={label}>Date</label>
            <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
          {busy ? 'Saving...' : editing ? 'Save changes' : 'Record Expense'}
        </button>
      </form>
    </Modal>
  )
}
