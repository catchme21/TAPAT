import type { ReactNode } from 'react'

// An in-app confirmation message, used instead of the browser's own popup.
export default function ConfirmDialog({
  title,
  children,
  confirmLabel,
  tone = 'brand',
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  tone?: 'brand' | 'danger'
  busy?: boolean
  confirmDisabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div role="alertdialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <h3 className="text-xl font-extrabold text-slate-900">{title}</h3>
        <div className="mt-3 space-y-2 text-slate-700">{children}</div>
        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onCancel} disabled={busy} className="rounded-lg px-4 py-2.5 font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
            className={`rounded-lg px-6 py-2.5 font-bold text-white disabled:opacity-50 ${tone === 'danger' ? 'bg-danger' : 'bg-brand'}`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
