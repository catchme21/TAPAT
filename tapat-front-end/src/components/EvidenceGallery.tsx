import { useEffect, useState } from 'react'
import Modal from './Modal'
import { apiBlob } from '../lib/api'
import type { EvidenceFile } from '../lib/participation'

function Thumb({ file, onOpen }: { file: EvidenceFile; onOpen: (url: string, name: string) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    let created: string | null = null
    apiBlob(`/evidence/${file.id}`)
      .then((b) => {
        if (!live) return
        created = URL.createObjectURL(b)
        setUrl(created)
      })
      .catch(() => live && setFailed(true))
    return () => {
      live = false
      if (created) URL.revokeObjectURL(created)
    }
  }, [file.id])

  if (failed) return <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-slate-200 text-center text-[10px] text-slate-500">Unavailable</div>
  if (!url) return <div className="h-20 w-20 animate-pulse rounded-lg bg-slate-200" />
  return (
    <button type="button" onClick={() => onOpen(url, file.originalName)} title={file.originalName} className="overflow-hidden rounded-lg border border-slate-300 hover:ring-2 hover:ring-brand">
      <img src={url} alt={file.originalName} className="h-20 w-20 object-cover" />
    </button>
  )
}

// Thumbnails of the evidence images. Click one to see it larger.
export default function EvidenceGallery({ files }: { files: EvidenceFile[] }) {
  const [open, setOpen] = useState<{ url: string; name: string } | null>(null)
  return (
    <div className="mt-2">
      <div className="text-xs font-bold text-slate-600">Evidence ({files.length})</div>
      <div className="mt-1 flex flex-wrap gap-2">
        {files.map((f) => (
          <Thumb key={f.id} file={f} onOpen={(url, name) => setOpen({ url, name })} />
        ))}
      </div>
      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)} wide>
          <img src={open.url} alt={open.name} className="max-h-[70vh] w-full object-contain" />
        </Modal>
      )}
    </div>
  )
}
