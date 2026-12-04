import { useState, type FormEvent } from 'react'
import Modal from '../components/Modal'
import { api } from '../lib/api'
import { errMsg } from '../lib/projects'

const input = 'w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand'
const label = 'mb-1 block text-lg font-extrabold text-slate-900'

export default function SafForm({
  schoolYear,
  current,
  onClose,
  onSaved,
}: {
  schoolYear: string
  current: number | null
  onClose: () => void
  onSaved: () => void
}) {
  const [sy, setSy] = useState(schoolYear)
  const [amount, setAmount] = useState(current != null ? String(current) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!/^\d{4}-\d{4}$/.test(sy)) return setError('School year must look like 2026-2027.')
    setBusy(true)
    try {
      await api('/saf', { method: 'PUT', body: JSON.stringify({ schoolYear: sy, amount: Number(amount) }) })
      onSaved()
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Approved CCS SAF Allocation" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className={label}>School Year</label>
          <input className={input} value={sy} onChange={(e) => setSy(e.target.value)} required />
        </div>
        <div>
          <label className={label}>Approved SAF (&#8369;)</label>
          <input type="number" min="0" step="0.01" className={input} value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </div>
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-accent py-4 text-sm font-bold text-slate-900 shadow hover:brightness-95 disabled:opacity-60">
          {busy ? 'Saving...' : 'Save allocation'}
        </button>
      </form>
    </Modal>
  )
}
