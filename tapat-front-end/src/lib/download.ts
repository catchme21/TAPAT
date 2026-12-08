import { apiBlob } from './api'

// Reports need the sign-in token, so they are fetched and then saved as a file.
export async function downloadReport(kind: string, schoolYear: string | null) {
  const blob = await apiBlob(`/reports/${kind}${schoolYear ? `?schoolYear=${schoolYear}` : ''}`)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `tapat-${kind}-${schoolYear ?? 'all-years'}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
