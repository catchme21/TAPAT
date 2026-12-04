import { STATUS_LABEL, type ProjectStatus } from '../lib/projects'

const STYLE: Record<ProjectStatus, string> = {
  under_review: 'bg-sky-100 text-sky-900',
  ongoing: 'bg-amber-100 text-amber-900',
  completed: 'bg-slate-200 text-slate-800',
  rejected: 'bg-red-100 text-red-800',
}

export default function StatusBadge({ status }: { status: ProjectStatus }) {
  return <span className={`rounded-full px-3 py-0.5 text-[10px] font-bold ${STYLE[status]}`}>{STATUS_LABEL[status]}</span>
}
