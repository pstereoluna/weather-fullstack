import { condition, displayDate, formatTemp, locationName } from './weather'
import type { Unit, WeatherRecord } from './types'

type Props = { record: WeatherRecord; unit: Unit }

export default function WeatherCard({ record, unit }: Props) {
  const [icon, description] = condition(record.weather_code)
  const isForecast = record.forecast.length === 5
    && record.start === record.local_time.slice(0, 10)
  const heading = isForecast ? '5-day forecast' : 'Highs and lows'

  let coldest = record.forecast[0]
  let warmest = coldest
  for (const day of record.forecast) {
    if (day.low <= coldest.low) coldest = day
    if (day.high > warmest.high) warmest = day
  }
  return (
    <>
      <section className="hero">
        <div>
          <small>
            {record.id && 'Saved · '}{record.local_time.replace('T', ' ')} local
          </small>
          <h1>{locationName(record)}</h1>
          <div className="reading">
            {formatTemp(record.temperature, unit)} <span>{description}</span>
          </div>
          <div className="air">
            US AQI {record.aqi ?? 'unavailable'}
          </div>
        </div>
        <span className="big" aria-hidden>{icon}</span>
      </section>
      <h2>{heading}</h2>
      <div className="days">
        {record.forecast.map((day) => {
          const [symbol, label] = condition(day.weather_code)
          return (
            <div className="day" key={day.date}>
              <strong>{displayDate(day.date)}</strong>
              <span className="symbol" aria-hidden>{symbol}</span>
              <span>{label}</span>
              <div>
                <b>{formatTemp(day.high, unit)}</b> / {formatTemp(day.low, unit)}
              </div>
            </div>
          )
        })}
      </div>
      <p>
        {record.forecast.length > 1 && (
          <>Highest: {formatTemp(warmest.high, unit)} on {displayDate(warmest.date)} · </>
        )}
        Lowest: {formatTemp(coldest.low, unit)} on {displayDate(coldest.date)}
      </p>
    </>
  )
}
