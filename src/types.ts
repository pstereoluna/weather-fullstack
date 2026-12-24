export type Query =
  | { kind: 'city'; name: string }
  | { kind: 'coords'; lat: number; lon: number }

export type DateRange = { start: string; end: string } | null
export type Unit = 'C' | 'F'

export type Day = {
  date: string
  low: number
  high: number
  weather_code: number | null
}

export type WeatherRecord = {
  id?: number
  query: string
  city: string
  region?: string
  country?: string
  lat?: number
  lon?: number
  temperature: number
  weather_code: number | null
  local_time: string
  aqi?: number | null
  start: string
  end: string
  forecast: Day[]
}
