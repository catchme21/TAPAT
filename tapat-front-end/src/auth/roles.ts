export type Role = 'student' | 'instructor' | 'officer' | 'admin_dean' | 'system_admin'
export type PortalId = 'admin' | 'instructor' | 'officer' | 'student'

export const ROLE_LABEL: Record<Role, string> = {
  student: 'Student',
  instructor: 'Instructor',
  officer: 'CSC-CCS Officer',
  admin_dean: 'Dean',
  system_admin: 'System Administrator',
}

// The welcome page has four portals. System Admin and Dean share the first one.
export const PORTALS: Record<PortalId, { label: string; roles: Role[]; idLabel: string }> = {
  admin: { label: 'Administrator/Dean', roles: ['system_admin', 'admin_dean'], idLabel: 'ID or Email' },
  instructor: { label: 'Instructor', roles: ['instructor'], idLabel: 'ID or Email' },
  officer: { label: 'CSC-CCS Officer', roles: ['officer'], idLabel: 'Student ID' },
  student: { label: 'Student', roles: ['student'], idLabel: 'Student ID' },
}

export interface NavItem {
  to: string
  label: string
}

const OVERVIEW = { to: '/app', label: 'Transparency Overview' }
const PROJECTS = { to: '/app/projects', label: 'Project & SAF Budget' }
const RECORDS = { to: '/app/records', label: 'Records & Penalties' }
const VOICE = { to: '/app/voice', label: 'Voice, Concerns, & Appeals' }
const EVENTS = { to: '/app/events', label: 'Events & Official Memos' }
const AUDIT = { to: '/app/audit', label: 'System Audit Trail' }
const USERS = { to: '/app/users', label: 'User Management' }
const SAF = { to: '/app/saf', label: 'SAF Management' }
const SECURITY = { to: '/app/security', label: 'Security Log' }
const YEARS = { to: '/app/years', label: 'School Years' }

export const NAV: Record<Role, NavItem[]> = {
  student: [OVERVIEW, PROJECTS, RECORDS, VOICE, EVENTS, AUDIT],
  officer: [OVERVIEW, PROJECTS, SAF, RECORDS, VOICE, EVENTS, AUDIT],
  instructor: [OVERVIEW, PROJECTS, VOICE, EVENTS, AUDIT],
  admin_dean: [OVERVIEW, PROJECTS, VOICE, EVENTS, AUDIT], // the Dean cannot manage users
  system_admin: [USERS, SECURITY, YEARS], // the System Administrator only manages accounts and roles
}





