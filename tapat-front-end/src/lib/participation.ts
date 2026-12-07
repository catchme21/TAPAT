import type { Role } from '../auth/roles'

export type PenaltyStatus = 'unsettled' | 'settled' | 'excused' | 'cancelled'
export type SubmissionType = 'suggestion' | 'concern' | 'appeal'
export type SubmissionStatus = 'under_review' | 'accepted' | 'declined'

export interface EvidenceFile {
  id: number
  originalName: string
  mimeType: string
  sizeBytes: number
}

export interface Appeal {
  files?: EvidenceFile[]
  id: number
  title: string
  details: string
  status: SubmissionStatus
  response: string | null
}

export interface Penalty {
  id: number
  studentName: string
  studentCode: string
  projectId: number | null
  eventName: string
  eventDate: string
  sanction: string
  status: PenaltyStatus
  note: string | null
  appeal: Appeal | null
}

export interface Submission {
  files?: EvidenceFile[]
  id: number
  type: SubmissionType
  title: string
  details: string
  status: SubmissionStatus
  response: string | null
  createdAt: string
  role: Role
  mine: boolean
  by: string | null
  penalty: { id: number; eventName: string; eventDate: string; sanction: string; status: PenaltyStatus } | null
}

export interface StudentOption {
  id: number
  studentId: string
  fullName: string
}

export const PENALTY_LABEL: Record<PenaltyStatus, string> = {
  unsettled: 'Unsettled',
  settled: 'Settled',
  excused: 'Excused / Cleared',
  cancelled: 'Cancelled',
}

export const SUB_STATUS_LABEL: Record<SubmissionStatus, string> = {
  under_review: 'Under Review',
  accepted: 'Accepted',
  declined: 'Declined',
}

export const TYPE_LABEL: Record<SubmissionType, string> = {
  suggestion: 'SUGGESTION',
  concern: 'CONCERN',
  appeal: 'APPEAL',
}

