export type ProjectStatus = 'under_review' | 'ongoing' | 'completed' | 'rejected'

export interface Deliverable {
  id: string
  label: string
  done: boolean
  signoff: boolean
}

export interface ProjectSummary {
  id: number
  title: string
  description: string
  semester: '1st' | '2nd'
  schoolYear: string
  status: ProjectStatus
  remarks: string | null
  proposedBudget: number
  approvedBudget: number | null
  disbursed: number
  deliverablesDone: number
  deliverablesTotal: number
  tcs: number | null
  createdAt: string
}

export interface ExpenseRow {
  id: number
  projectId: number
  description: string
  amount: number
  expenseDate: string
  voided: boolean
  voidReason: string | null
}

export interface ProjectDetail extends ProjectSummary {
  deliverables: Deliverable[]
  expenses: ExpenseRow[]
}

export interface SafSummary {
  schoolYear: string
  allocation: number | null
  approvedToProjects: number
  disbursed: number
  remainingBalance: number | null
}

const fmt = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

export const peso = (n: number | null | undefined) => (n == null ? '\u2014' : fmt.format(n))

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  under_review: 'UNDER REVIEW',
  ongoing: 'ONGOING',
  completed: 'COMPLETED',
  rejected: 'REJECTED',
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

export function currentSchoolYear() {
  const d = new Date()
  const y = d.getFullYear()
  return d.getMonth() >= 5 ? `${y}-${y + 1}` : `${y - 1}-${y}`
}

export const today = () => new Date().toLocaleDateString('en-CA')
