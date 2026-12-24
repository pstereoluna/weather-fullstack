import { useState, useEffect } from 'react'
import WeatherCard from './WeatherCard'
import History from './History'
import SearchForm from './SearchForm'
import { locationName } from './weather'
import { api, requestData } from './api'
import type { DateRange, Query, Unit, WeatherRecord } from './types'

const emptyQuery: Query = { kind: 'city', name: '' }

export default function App() {
  const [query, setQuery] = useState<Query>(emptyQuery)
  const [dates, setDates] = useState<DateRange>(null)
  const [editingId, setEditingId] = useState<number>()
  const [selected, setSelected] = useState<WeatherRecord>()
  const [records, setRecords] = useState<WeatherRecord[]>([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [unit, setUnit] = useState<Unit>('C')
  const record = selected ?? records[0]

  useEffect(() => {
    async function loadHistory() {
      try {
        const saved = await api('/records')
        setRecords(saved)
        if (!saved.length) {
          const preview = await api('/preview', 'POST', { city: 'Boston' })
          setSelected(preview)
        }
      } catch (error) {
        setError(error instanceof Error ? error.message : 'Could not load weather')
      } finally {
        setBusy(false)
      }
    }

    loadHistory()
  }, [])

  function reset() {
    setQuery(emptyQuery)
    setDates(null)
    setEditingId(undefined)
    setError('')
  }

  async function locate() {
    setBusy(true)
    setError('')
    try {
      if (!navigator.geolocation) throw new Error('GPS unavailable.')
      const coords = await new Promise<GeolocationCoordinates>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(
          (position) => resolve(position.coords),
          () => reject(new Error("Couldn't get your location.")),
          { timeout: 8000 },
        ),
      )
      const gps: Query = {
        kind: 'coords',
        lat: Number(coords.latitude.toFixed(2)),
        lon: Number(coords.longitude.toFixed(2)),
      }
      const preview = await api('/preview', 'POST', requestData(gps, null))
      reset()
      setQuery(gps)
      setSelected(preview)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not get location')
    } finally {
      setBusy(false)
    }
  }

  async function saveRecord() {
    setBusy(true)
    setError('')
    try {
      const payload = requestData(query, dates)
      const result: WeatherRecord = editingId !== undefined
        ? await api('/records/' + editingId, 'PUT', payload)
        : await api('/records', 'POST', payload)

      if (editingId !== undefined) {
        setRecords((items) => items.map((item) => item.id === editingId ? result : item))
      } else {
        setRecords((items) => [result, ...items])
      }
      setSelected(result)
      reset()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save record')
    } finally {
      setBusy(false)
    }
  }

  async function deleteRecord(target: WeatherRecord) {
    if (!confirm('Delete ' + locationName(target) + '?')) return
    setBusy(true)
    setError('')
    try {
      await api('/records/' + target.id, 'DELETE')
      setRecords((items) => items.filter((item) => item.id !== target.id))
      setSelected((current) => current?.id === target.id ? undefined : current)
      if (editingId === target.id) reset()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not delete record')
    } finally {
      setBusy(false)
    }
  }

  function openRecord(item: WeatherRecord, edit = false) {
    setSelected(item)
    reset()
    if (edit) {
      setEditingId(item.id)
      setDates({ start: item.start, end: item.end })
      if (item.lat != null && item.lon != null) {
        setQuery({ kind: 'coords', lat: item.lat, lon: item.lon })
      } else {
        setQuery({ kind: 'city', name: item.query })
      }
    }
    window.scrollTo(0, 0)
  }

  return (
    <main>
      <header>
        Weather Notebook
        <button className="unit" onClick={() => setUnit(unit === 'C' ? 'F' : 'C')} title="Switch units">
          °{unit}
        </button>
      </header>
      <SearchForm
        query={query}
        dates={dates}
        editing={editingId !== undefined}
        busy={busy}
        setQuery={setQuery}
        setDates={setDates}
        onLocate={locate}
        onSave={saveRecord}
        onCancel={reset}
      />
      {busy && <p role="status">Loading...</p>}
      {error && <p role="alert">{error}</p>}
      {record && <WeatherCard record={record} unit={unit} />}
      <History records={records} busy={busy} openRecord={openRecord} deleteRecord={deleteRecord} />
      <footer>
        Xiaoyuan Lu | Weather by <a href="https://open-meteo.com/">Open-Meteo</a> | Air quality by
        CAMS via Open-Meteo
        <details>
          <summary>About PM Accelerator</summary>
          <p>
            <a href="https://www.linkedin.com/school/pmaccelerator/">Product Manager Accelerator</a>{' '}
            helps students and experienced product managers develop product and leadership skills.
            In its AI bootcamp, participants work with engineers, data scientists and designers
            to build and launch an AI product.
          </p>
        </details>
      </footer>
    </main>
  )
}
