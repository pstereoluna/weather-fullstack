import type { Unit, WeatherRecord } from './types'

export function locationName(record: WeatherRecord) {
  const parts = [record.city, record.region, record.country].filter(Boolean)
  return [...new Set(parts)].join(', ')
}

export function formatTemp(celsius: number, unit: Unit) {
  const value = unit === 'F' ? celsius * 1.8 + 32 : celsius
  return Math.round(value) + ' ' + unit
}

export function condition(weatherCode: number | null): [string, string] {
  if (weatherCode === null) return ['☁️', 'Unavailable']
  if (weatherCode === 0) return ['☀️', 'Clear']
  if (weatherCode === 1) return ['🌤️', 'Mainly clear']
  if (weatherCode === 2) return ['🌤️', 'Partly cloudy']
  if (weatherCode === 3) return ['☁️', 'Overcast']
  if (weatherCode === 45 || weatherCode === 48) return ['🌫️', 'Fog']
  if ([51, 53, 55, 56, 57].includes(weatherCode)) return ['🌧️', 'Drizzle']
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(weatherCode)) return ['🌧️', 'Rain']
  if ([71, 73, 75, 77, 85, 86].includes(weatherCode)) return ['❄️', 'Snow']
  if ([95, 96, 97, 99].includes(weatherCode)) return ['⛈️', 'Thunderstorms']
  return ['☁️', 'Unavailable']
}

export function displayDate(day: string) {
  return day.slice(5)
}
