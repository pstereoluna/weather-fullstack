import type { DateRange, Query } from './types'

export function requestData(query: Query, dates: DateRange) {
  const location = query.kind === 'city'
    ? { city: query.name }
    : { lat: query.lat, lon: query.lon }
  return dates ? { ...location, ...dates } : location
}

export async function api(path: string, method = 'GET', data?: object) {
  const response = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (response.status === 204) return
  if (response.status === 500) throw new Error('Server error')
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Request failed')
  return body
}
