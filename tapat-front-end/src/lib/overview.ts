import type { ProjectStatus, ProjectSummary, SafSummary } from './projects'

export interface Scope {
  label: string
  done: number
  total: number
  percent: number | null
}

export interface MissingItem {
  projectId: number
  title: string
  status: ProjectStatus
  items: string[]
}

export interface ActivityItem {
  id: number
  label: string
  text: string
  by: string
  at: string
}

export interface OverviewData {
  schoolYear: string
  semester: '1st' | '2nd'
  saf: SafSummary
  tcs: {
    semester: Scope
    schoolYear: Scope
    overall: Scope
    breakdown: Scope[]
    missing: MissingItem[]
  }
  projects: ProjectSummary[]
  activity: ActivityItem[]
}

export const pct = (n: number | null | undefined) => (n == null ? '\u2014' : `${n.toFixed(1)}%`)

export function timeAgo(iso: string) {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  return new Date(iso).toLocaleDateString()
}
