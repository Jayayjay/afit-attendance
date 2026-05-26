import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import api from '../../api'
import Layout from '../../components/Layout'

const REFRESH_INTERVAL = 25_000

export default function LiveQR() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const [qr, setQr] = useState(null)
  const [timeLeft, setTimeLeft] = useState(REFRESH_INTERVAL / 1000)
  const [closing, setClosing] = useState(false)
  const [error, setError] = useState('')
  const timerRef = useRef(null)
  const countdownRef = useRef(null)

  const fetchQR = useCallback(async () => {
    try {
      const { data } = await api.get(`/sessions/${sessionId}/qr`)
      setQr(data)
      setTimeLeft(REFRESH_INTERVAL / 1000)
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Session may have closed')
    }
  }, [sessionId])

  useEffect(() => {
    fetchQR()
    timerRef.current     = setInterval(fetchQR, REFRESH_INTERVAL)
    countdownRef.current = setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000)
    return () => { clearInterval(timerRef.current); clearInterval(countdownRef.current) }
  }, [fetchQR])

  const closeSession = async () => {
    if (!window.confirm('Close this session? Students will no longer be able to mark attendance.')) return
    setClosing(true)
    try {
      await api.post(`/sessions/${sessionId}/close`)
      navigate('/lecturer')
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to close session')
      setClosing(false)
    }
  }

  const expiring = timeLeft <= 5

  return (
    <Layout eyebrow="Session" title="Live QR">
      {error && <div className="alert-error mb-6">{error}</div>}

      {!qr && !error && (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 rounded-full border-2 border-signal-400 border-t-transparent animate-spin" />
        </div>
      )}

      {qr && (
        <div className="max-w-sm space-y-4">
          <div className="card flex flex-col items-center gap-4">
            <div className="bg-white rounded-md p-3 w-64 h-64 flex items-center justify-center"
              dangerouslySetInnerHTML={{ __html: qr.qr_svg }} />
            <div className="text-center">
              <p className="text-xs text-ink-300">Refreshes in</p>
              <p className={`text-2xl font-mono font-semibold ${expiring ? 'text-red-300' : 'text-signal-300'}`}>
                {timeLeft}s
              </p>
            </div>
            <p className="text-xs text-ink-400 font-mono break-all text-center">
              {sessionId}
            </p>
          </div>

          <div className="flex gap-3">
            <Link to={`/lecturer/session/${sessionId}/roster`} className="btn-outline flex-1">
              View roster
            </Link>
            <button onClick={closeSession} disabled={closing} className="btn-danger flex-1">
              {closing ? 'Closing…' : 'Close session'}
            </button>
          </div>
        </div>
      )}
    </Layout>
  )
}
