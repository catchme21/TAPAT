import { useState } from 'react'
import type { StudentOption } from '../lib/participation'

// Find one student by typing part of the name or the ID. Enter picks the first match.
export default function StudentPicker({
  students,
  value,
  onChange,
  hide,
}: {
  students: StudentOption[]
  value: string
  onChange: (code: string) => void
  hide?: Set<string>
}) {
  const [q, setQ] = useState('')
  const selected = students.find((s) => s.studentId === value)
  const term = q.trim().toLowerCase()
  const matches = students
    .filter((s) => !hide?.has(s.studentId))
    .filter((s) => !term || s.fullName.toLowerCase().includes(term) || s.studentId.toLowerCase().includes(term))
    .slice(0, 8)

  if (selected) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-brand bg-emerald-50 px-4 py-3">
        <span className="font-bold text-slate-900">
          {selected.fullName} <span className="font-normal text-slate-500">({selected.studentId})</span>
        </span>
        <button
          type="button"
          onClick={() => {
            onChange('')
            setQ('')
          }}
          className="text-sm font-bold text-brand hover:underline"
        >
          Change
        </button>
      </div>
    )
  }

  return (
    <div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (matches[0]) onChange(matches[0].studentId)
          }
        }}
        placeholder="Search by name or student ID"
        className="w-full rounded-lg border border-slate-300 bg-[#e4eef8] px-4 py-3 outline-none focus:ring-2 focus:ring-brand"
      />
      <div className="mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white">
        {matches.length === 0 && <p className="p-3 text-sm text-slate-500">No student found.</p>}
        {matches.map((s) => (
          <button
            type="button"
            key={s.id}
            onClick={() => onChange(s.studentId)}
            className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-emerald-50"
          >
            <span className="font-semibold">{s.fullName}</span>
            <span className="text-slate-500">{s.studentId}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
