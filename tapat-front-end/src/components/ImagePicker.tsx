import { useEffect, useRef, useState } from 'react'

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']

const UploadIcon = () => (
  <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
  </svg>
)

// A button-style image picker: click or drag and drop, previews, remove, and a limit.
export default function ImagePicker({
  files,
  onChange,
  onError,
  label = 'Evidence (images, required)',
  max = 3,
  maxMb = 5,
}: {
  files: File[]
  onChange: (files: File[]) => void
  onError: (message: string) => void
  label?: string
  max?: number
  maxMb?: number
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [urls, setUrls] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const full = files.length >= max

  useEffect(() => {
    const created = files.map((f) => URL.createObjectURL(f))
    setUrls(created)
    return () => created.forEach((u) => URL.revokeObjectURL(u))
  }, [files])

  function add(list: File[]) {
    if (list.length === 0) return
    const ok = list.filter((f) => ALLOWED.includes(f.type) && f.size <= maxMb * 1024 * 1024)
    if (ok.length !== list.length) onError(`Only JPG, PNG or WEBP images up to ${maxMb} MB are allowed.`)
    else onError('')
    const next = [...files, ...ok].slice(0, max)
    if (files.length + ok.length > max) onError(`You can attach up to ${max} images.`)
    onChange(next)
  }

  return (
    <div className="mt-4">
      <label className="mb-1 block text-sm font-extrabold text-slate-900">{label}</label>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? [])
          e.target.value = ''
          add(picked)
        }}
      />
      <button
        type="button"
        disabled={full}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          if (!full) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          if (!full) add(Array.from(e.dataTransfer.files))
        }}
        className={`flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
          full
            ? 'cursor-not-allowed border-slate-300 bg-slate-100 text-slate-400'
            : dragging
              ? 'border-brand bg-emerald-50 text-brand'
              : 'border-slate-400 bg-slate-50 text-slate-800 hover:border-brand hover:bg-emerald-50'
        }`}
      >
        <UploadIcon />
        <span className="font-extrabold">{full ? 'Maximum images attached' : 'Upload Evidence'}</span>
        <span className="text-xs text-slate-500">
          Click to choose, or drop photos here ({files.length}/{max}). JPG, PNG or WEBP, up to {maxMb} MB each.
        </span>
      </button>

      {files.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-3">
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`} className="relative">
              {urls[i] && <img src={urls[i]} alt={f.name} className="h-20 w-20 rounded-lg border border-slate-300 object-cover" />}
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                onClick={() => onChange(files.filter((_, j) => j !== i))}
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-danger text-sm font-bold leading-none text-white shadow"
              >
                &times;
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
