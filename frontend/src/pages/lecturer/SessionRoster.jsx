import { useCallback, useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import api from '../../api'
import Layout from '../../components/Layout'

export default function SessionRoster() {
  const { sessionId } = useParams()
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/sessions/${sessionId}/roster`)
      setRecords(data)
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to load roster')
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    load()
    const poll = setInterval(load, 10_000)
    return () => clearInterval(poll)
  }, [load])

  return (
    <Layout
      eyebrow="Session"
      title="Roster"
      actions={
        <>
          <span className="badge-blue">{records.length} present</span>
          <Link to={`/lecturer/session/${sessionId}/qr`} className="btn-outline text-xs">← Back to QR</Link>
        </>
      }
    >
      {loading && <p className="text-ink-300">Loading…</p>}
      {error   && <div className="alert-error">{error}</div>}

      {!loading && records.length === 0 && (
        <div className="card text-center text-ink-300 py-12">
          No students have marked attendance yet.
        </div>
      )}

      {records.length > 0 && (
        <div className="rounded-lg border border-ink-600 bg-ink-800/60 overflow-hidden">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Student ID</th>
                <th>Marked at</th>
                <th>Location</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r, i) => (
                <tr key={r.record_id}>
                  <td className="text-ink-400">{i + 1}</td>
                  <td className="font-mono text-ink-100">{r.student_id}</td>
                  <td className="text-ink-200 text-xs">
                    {new Date(r.marked_at / 1_000_000).toLocaleTimeString()}
                  </td>
                  <td className="font-mono text-ink-300 text-xs">
                    {r.student_lat.toFixed(4)}, {r.student_lng.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-ink-400 mt-3 text-right">Auto-refreshes every 10 seconds</p>
    </Layout>
  )
}
