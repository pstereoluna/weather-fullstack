import { locationName } from './weather'
import type { WeatherRecord } from './types'

type Props = {
  records: WeatherRecord[]
  busy: boolean
  openRecord: (item: WeatherRecord, edit?: boolean) => void
  deleteRecord: (item: WeatherRecord) => void
}

export default function History({ records, busy, openRecord, deleteRecord }: Props) {
  return (
    <>
      <div className="heading">
        <h2>Saved records</h2>
        <a href="/export">Export JSON</a>
      </div>
      {!busy && !records.length && <p>No saved records</p>}
      {records.map((record) => (
        <div className="row" key={record.id}>
          <button className="title" disabled={busy} onClick={() => openRecord(record)}>
            {locationName(record)}
            <small>
              {record.start} - {record.end}
            </small>
          </button>
          <button disabled={busy} onClick={() => openRecord(record, true)}>
            Edit
          </button>
          <button disabled={busy} onClick={() => deleteRecord(record)}>
            Delete
          </button>
        </div>
      ))}
    </>
  )
}
