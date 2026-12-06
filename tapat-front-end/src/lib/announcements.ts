export interface Announcement {
  id: number
  kind: 'event' | 'memo'
  title: string
  body: string
  eventDate: string
  endDate: string | null
}

const local = (d: string) => new Date(d + 'T00:00:00')
const full = { month: 'long', day: 'numeric', year: 'numeric' } as const

// "December 18, 2026" or "January 11\u201315, 2027"
export function formatRange(start: string, end: string | null) {
  const a = local(start)
  if (!end || end === start) return a.toLocaleDateString('en-US', full)
  const b = local(end)
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${a.toLocaleDateString('en-US', { month: 'long' })} ${a.getDate()}\u2013${b.getDate()}, ${a.getFullYear()}`
  }
  return `${a.toLocaleDateString('en-US', full)} \u2013 ${b.toLocaleDateString('en-US', full)}`
}

// Upcoming until the last day of the event has passed.
export const isUpcoming = (a: Announcement, today: string) => (a.endDate ?? a.eventDate) >= today
