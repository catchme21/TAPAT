import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { errMsg } from '../lib/projects'

interface Msg {
  role: 'user' | 'assistant'
  text: string
  sources?: { key: string; title: string }[]
  error?: boolean
}

const SUGGESTIONS = [
  'How much SAF is left this school year?',
  'What is our current TCS?',
  'Which requirements are still missing?',
  'How do I appeal an absence citation?',
]

// The slide-over chat for the TAPAT AI Assistant.
export default function AssistantPanel({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [info, setInfo] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api<{ enabled: boolean }>('/ai/status')
      .then((s) => setEnabled(s.enabled))
      .catch(() => setEnabled(false))
  }, [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs, busy])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function send(question: string) {
    const q = question.trim()
    if (!q || busy) return
    setText('')
    setMsgs((m) => [...m, { role: 'user', text: q }])
    setBusy(true)
    try {
      const res = await api<{ answer: string; sources: { key: string; title: string }[] }>('/ai/ask', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      })
      setMsgs((m) => [...m, { role: 'assistant', text: res.answer, sources: res.sources }])
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', text: errMsg(e), error: true }])
    } finally {
      setBusy(false)
    }
  }

  async function refresh() {
    setInfo('Refreshing...')
    try {
      const r = await api<{ total: number; embedded: number; removed: number }>('/ai/reindex', { method: 'POST' })
      setInfo(`Assistant data refreshed: ${r.total} items (${r.embedded} updated, ${r.removed} removed).`)
    } catch (e) {
      setInfo(errMsg(e))
    }
  }

  return (
    <div className="fixed inset-0 z-[55] flex justify-end bg-black/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-full w-full flex-col bg-white shadow-2xl sm:w-[26rem]">
        <div className="flex items-center justify-between bg-sidebar px-5 py-4 text-white">
          <div>
            <div className="text-lg font-extrabold">TAPAT AI Assistant</div>
            <div className="text-[11px] text-emerald-300">Answers from TAPAT&apos;s public data</div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-3xl leading-none text-white/80">&times;</button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
          {enabled === false && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">The AI assistant is not set up yet. Ask the administrator to add the AI key to the server.</p>
          )}
          {msgs.length === 0 && enabled !== false && (
            <div>
              <p className="text-sm text-slate-600">Ask about budgets, expenses, the TCS, projects, announcements, or how TAPAT works. You can write in English or Filipino.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => void send(s)} className="rounded-full border border-brand px-3 py-1.5 text-left text-xs font-bold text-brand hover:bg-brand hover:text-white">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${
                  m.role === 'user' ? 'bg-brand text-white' : m.error ? 'bg-red-50 text-danger' : 'bg-white text-slate-800 shadow'
                }`}
              >
                {m.text}
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-2 border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                    Based on: {m.sources.map((s) => s.title).join(' | ')}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <div className="text-sm text-slate-500">Thinking...</div>}
          <div ref={endRef} />
        </div>

        <div className="border-t border-slate-200 p-3">
          {user?.role === 'admin_dean' && (
            <div className="mb-2 text-xs">
              <button onClick={() => void refresh()} className="font-bold text-brand hover:underline">Refresh assistant data</button>
              {info && <span className="ml-2 text-slate-500">{info}</span>}
            </div>
          )}
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              void send(text)
            }}
            className="flex gap-2"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="Ask a question..."
              disabled={enabled === false}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:ring-2 focus:ring-brand disabled:bg-slate-100"
            />
            <button type="submit" disabled={busy || !text.trim() || enabled === false} className="rounded-xl bg-accent px-4 text-sm font-bold text-slate-900 disabled:opacity-50">
              Ask
            </button>
          </form>
          <p className="mt-2 text-[10px] leading-tight text-slate-400">
            AI answers can be incomplete or wrong. Check important figures on the Projects page. Do not type private information. Questions are logged.
          </p>
        </div>
      </div>
    </div>
  )
}
