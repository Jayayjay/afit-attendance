import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '../../api'
import Layout from '../../components/Layout'

export default function AuditTrail() {
  const { recordId } = useParams()
  const navigate = useNavigate()
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(!!recordId)
  const [error, setError]     = useState('')
  const [customId, setCustomId] = useState(recordId ?? '')

  const load = async (id) => {
    setLoading(true); setError('')
    try {
      const { data } = await api.get(`/attendance/audit/${encodeURIComponent(id)}`)
      setEntries(data)
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to load audit trail')
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (recordId) load(recordId)
  }, [recordId])

  const handleSearch = (e) => {
    e.preventDefault()
    if (customId.trim()) load(customId.trim())
  }

  return (
    <Layout eyebrow="Admin" title="Audit trail">
      <button onClick={() => navigate('/admin')}
        className="text-xs text-signal-300 hover:text-signal-200 mb-6 inline-flex items-center gap-1">
        ← Back to overview
      </button>

      <form onSubmit={handleSearch} className="card mb-6 max-w-2xl">
        <label className="label">Record ID</label>
        <div className="flex gap-3">
          <input className="input font-mono flex-1"
            placeholder="ATT_sessionId_studentId"
            value={customId} onChange={(e) => setCustomId(e.target.value)} />
          <button type="submit" className="btn-primary">Lookup</button>
        </div>
      </form>

      {error   && <div className="alert-error mb-4">{error}</div>}
      {loading && <div className="w-6 h-6 rounded-full border-2 border-signal-400 border-t-transparent animate-spin" />}

      {!loading && entries.length === 0 && !error && (
        <p className="text-ink-400 text-sm">Enter a record ID above to view its blockchain history.</p>
      )}

      {entries.length > 0 && (
        <>
          <p className="text-xs text-ink-300 mb-4">{entries.length} transaction(s)</p>
          <div className="space-y-3">
            {entries.map((e) => (
              <div key={e.tx_id} className={`card border-l-2 ${e.is_delete ? 'border-l-red-400' : 'border-l-emerald-400'}`}>
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-ink-400 truncate">TX: {e.tx_id}</p>
                    <p className="text-sm text-ink-300 mt-1">
                      {new Date(e.timestamp / 1_000_000).toLocaleString()}
                    </p>
                  </div>
                  <span className={e.is_delete ? 'badge-red' : 'badge-green'}>
                    {e.is_delete ? 'Delete' : 'Write'}
                  </span>
                </div>
                {e.value && (
                  <div className="grid sm:grid-cols-2 gap-2 text-xs text-ink-300 pt-3 border-t border-ink-600/60">
                    <p><span className="text-ink-200">Student:</span> <span className="font-mono">{e.value.student_id}</span></p>
                    <p><span className="text-ink-200">Session:</span> <span className="font-mono">{e.value.session_id}</span></p>
                    <p><span className="text-ink-200">Location:</span> <span className="font-mono">{e.value.student_lat.toFixed(5)}, {e.value.student_lng.toFixed(5)}</span></p>
                    <p><span className="text-ink-200">Recorded:</span> {new Date(e.value.marked_at / 1_000_000).toLocaleString()}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </Layout>
  )
}
