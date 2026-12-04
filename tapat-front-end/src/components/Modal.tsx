import { useEffect, type ReactNode } from 'react'

export default function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={`my-8 w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} rounded-2xl bg-white p-6 shadow-xl`}>
        <div className="mb-4 flex items-start justify-between border-b border-slate-200 pb-3">
          <h2 className="text-2xl font-extrabold text-slate-900">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-3xl leading-none text-slate-500 hover:text-slate-900">
            &times;
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
