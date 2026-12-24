import type { FormEvent } from 'react'
import type { DateRange, Query } from './types'

type Props = {
  query: Query
  dates: DateRange
  busy: boolean
  editing: boolean
  setQuery: (query: Query) => void
  setDates: (dates: DateRange) => void
  onLocate: () => void
  onSave: () => void
  onCancel: () => void
}

export default function SearchForm({
  query, dates, busy, editing, setQuery, setDates, onLocate, onSave, onCancel,
}: Props) {
  const usingGps = query.kind === 'coords'
  const location = usingGps ? `${query.lat}, ${query.lon}` : query.name

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!busy) onSave()
  }

  function toggleDates(checked: boolean) {
    setDates(checked ? { start: '', end: '' } : null)
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="bar">
        <input
          aria-label={usingGps ? 'Approximate coordinates' : 'City'}
          placeholder="Search a city"
          required
          minLength={2}
          readOnly={busy || usingGps}
          value={location}
          onChange={(event) => setQuery({ kind: 'city', name: event.target.value })}
        />
        {!editing && (
          <button type="button" disabled={busy} onClick={onLocate}>
            My location
          </button>
        )}
        <button className="primary" disabled={busy}>
          {editing ? 'Update' : 'Search & save'}
        </button>
      </div>
      <div className="options">
        <label>
          <input
            type="checkbox"
            disabled={busy}
            checked={dates !== null}
            onChange={(event) => toggleDates(event.target.checked)}
          />{' '}
          Custom dates
        </label>
        {dates ? (
          <>
            <label>
              From{' '}
              <input
                type="date"
                required
                disabled={busy}
                value={dates.start}
                onChange={(event) => setDates({ ...dates, start: event.target.value })}
              />
            </label>
            <label>
              To{' '}
              <input
                type="date"
                required
                disabled={busy}
                value={dates.end}
                onChange={(event) => setDates({ ...dates, end: event.target.value })}
              />
            </label>
            <span>Past 30 days to next 7 days</span>
          </>
        ) : (
          <span>5 days</span>
        )}
        {(editing || usingGps) && (
          <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        )}
      </div>
      {usingGps && <p>Saved records and exports include these coordinates.</p>}
    </form>
  )
}
