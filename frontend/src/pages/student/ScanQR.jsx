import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import api from '../../api'
import Layout from '../../components/Layout'

export default function ScanQR() {
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')
  const scannerRef = useRef(null)
  const qrRef = useRef(null)

  useEffect(() => () => {
    if (scannerRef.current?.isScanning) scannerRef.current.stop().catch(() => {})
  }, [])

  const startScan = async () => {
    setStatus('scanning'); setMessage('')
    const scanner = new Html5Qrcode('qr-reader')
    scannerRef.current = scanner
    try {
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 250 },
        (decodedText) => handleScan(decodedText, scanner),
        () => {}
      )
    } catch {
      setStatus('error'); setMessage('Camera access denied or unavailable')
    }
  }

  const handleScan = async (text, scanner) => {
    await scanner.stop()
    setStatus('submitting')

    const parts = text.split(':')
    if (parts.length < 2) {
      setStatus('error'); setMessage('Invalid QR code format')
      return
    }
    const [session_id, nonce] = parts

    let latitude, longitude
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000 })
      )
      latitude = pos.coords.latitude
      longitude = pos.coords.longitude
    } catch {
      setStatus('error'); setMessage('Location access denied — GPS is required')
      return
    }

    try {
      await api.post('/attendance/mark', { session_id, nonce, latitude, longitude })
      setStatus('success'); setMessage('Attendance marked successfully')
    } catch (e) {
      setStatus('error'); setMessage(e.response?.data?.detail ?? 'Failed to mark attendance')
    }
  }

  const reset = () => { setStatus('idle'); setMessage('') }

  return (
    <Layout eyebrow="Scanner" title="Mark attendance">
      <div className="max-w-md">

        {status === 'idle' && (
          <div className="card">
            <p className="text-sm text-ink-300 mb-5">
              Point your camera at the QR code your lecturer is displaying.
            </p>
            <button className="btn-primary w-full" onClick={startScan}>Open camera</button>
          </div>
        )}

        {status === 'scanning' && (
          <div className="card">
            <div className="relative aspect-square w-full overflow-hidden rounded-md border border-signal-400/40 bg-ink-950">
              <span className="absolute top-2 left-2 w-4 h-4 border-l-2 border-t-2 border-signal-400" />
              <span className="absolute top-2 right-2 w-4 h-4 border-r-2 border-t-2 border-signal-400" />
              <span className="absolute bottom-2 left-2 w-4 h-4 border-l-2 border-b-2 border-signal-400" />
              <span className="absolute bottom-2 right-2 w-4 h-4 border-r-2 border-b-2 border-signal-400" />
              <div id="qr-reader" ref={qrRef} className="w-full h-full" />
            </div>
            <p className="text-center text-xs text-ink-300 mt-3">Scanning…</p>
            <button onClick={reset} className="btn-ghost w-full mt-2 text-xs">Cancel</button>
          </div>
        )}

        {status === 'submitting' && (
          <div className="card text-center">
            <div className="w-10 h-10 rounded-full border-2 border-signal-400 border-t-transparent animate-spin mx-auto" />
            <p className="text-sm text-ink-300 mt-3">Submitting attendance…</p>
          </div>
        )}

        {status === 'success' && (
          <div className="card text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full border border-emerald-400/40 bg-emerald-400/10 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-6 h-6 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12l5 5 9-11" />
              </svg>
            </div>
            <p className="font-semibold text-emerald-300">{message}</p>
            <button onClick={reset} className="btn-primary w-full">Scan another</button>
          </div>
        )}

        {status === 'error' && (
          <div className="card text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full border border-red-400/40 bg-red-400/10 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-6 h-6 text-red-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 6l12 12M18 6l-12 12" />
              </svg>
            </div>
            <p className="font-semibold text-red-300">{message}</p>
            <button onClick={reset} className="btn-outline w-full">Try again</button>
          </div>
        )}
      </div>
    </Layout>
  )
}
